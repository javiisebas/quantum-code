'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createLatestSender, type LatestSender } from './latest-sender';
import {
    fetchInputs,
    fetchPrivate,
    fetchState,
    publishPrivate,
    publishState,
    RoomAuthError,
    submitInput,
} from './live-client';
import { holdChannel, watchChannel } from './room-connections';
import { createSeatPublisher } from './seat-publisher';
import type { SignalChannel } from './signals';

/**
 * Client hooks for live, phase-based games — the moving half of the game loop:
 *
 *  - `useLiveState`      (phone + spectator): follow the host's published PUBLIC state.
 *  - `useLiveInputs`     (host): follow every seat's submissions for a round.
 *  - `usePublishedState` (host): mirror the host's authoritative state to the room so
 *                         phones see each phase change.
 *  - `usePrivateState`   (phone): follow THIS seat's own private slice (a secret shown to
 *                         exactly one player, e.g. Sintonía's target for the psychic).
 *  - `usePublishedPrivate`(host): write one seat's private slice when it changes.
 *  - `usePublishedPrivates`(host): the same for several seats, a different value for each.
 *  - `useSubmitInput`     (phone): deliver this seat's input for a round, newest value wins.
 *
 * Host calls carry the room's host token; a phone's private read carries its seat token, so a
 * secret never rides the public state document. Reads happen as soon as the room's signal channel
 * says that something changed (see `signal-connection.ts`); the periods below are how often they
 * poll while that channel is down, and it drops to a slow check while it works.
 */

const STATE_POLL_MS = 1_200;
const INPUTS_POLL_MS = 1_000;
const PRIVATE_POLL_MS = 1_200;
/** A dragged needle changes dozens of times a second; this caps it at about five sends. */
const INPUT_GAP_MS = 200;

interface PrivateJob<V> {
    game: string;
    code: number;
    round: number;
    seat: number;
    value: V;
    hostToken: string;
}

/** A `createLatestSender` that lives as long as the component. `send` must not close over props. */
function useLatestSender<T>(
    send: (job: T) => Promise<void>,
    options?: Parameters<typeof createLatestSender<T>>[1],
): LatestSender<T> {
    const [sender] = useState(() => createLatestSender(send, options));
    useEffect(() => {
        sender.start();
        return sender.stop;
    }, [sender]);
    return sender;
}

/**
 * Keep the room's connection carrying a channel for as long as the screen is mounted, also while
 * it is not reading from it, so that no change of phase has to reopen the connection.
 */
function useHeldChannel(game: string, code: number | null, channel: SignalChannel): void {
    useEffect(
        () => (code === null ? undefined : holdChannel(game, code, channel)),
        [game, code, channel],
    );
}

/**
 * Phone side: the room's current public state, kept fresh. Re-renders only when the host publishes
 * a new `rev`. `null` until the first successful read, and again if the room is closed.
 */
export function useLiveState<S>({
    game,
    code,
    intervalMs = STATE_POLL_MS,
}: {
    game: string;
    code: number | null;
    intervalMs?: number;
}): S | null {
    const [state, setState] = useState<S | null>(null);

    useEffect(() => {
        if (code === null) {
            setState(null);
            return;
        }

        let lastRev: number | null = null;
        return watchChannel({
            game,
            code,
            channel: 'state',
            intervalMs,
            read: async (signal) => {
                const doc = await fetchState<S>(game, code, signal);
                // Any other `rev`, even a lower one: the host may be on another device by now.
                if (signal.aborted || doc?.rev === lastRev) return;
                // Gone after having been there: the room was closed.
                lastRev = doc?.rev ?? null;
                setState(doc?.state ?? null);
            },
            isKnown: (notice) => notice.type === 'state' && notice.rev === lastRev,
        });
    }, [game, code, intervalMs]);

    return state;
}

/**
 * Host side: every seat's submitted input for `round`, refreshed while `active`. Requires the
 * host token (reading all inputs is host-only). Returns `{ [seat]: value }`.
 */
export function useLiveInputs<V>({
    game,
    code,
    round,
    active,
    hostToken,
    intervalMs = INPUTS_POLL_MS,
    onUnauthorized,
}: {
    game: string;
    code: number | null;
    round: number;
    active: boolean;
    hostToken: string | null;
    intervalMs?: number;
    /**
     * Called once if the server REJECTS this host token (see `RoomAuthError`). Every other
     * failure is treated as transient and swallowed, but this one is terminal — without a way
     * to hear about it, a host whose capability died sits watching an empty roster forever.
     */
    onUnauthorized?: () => void;
}): Record<number, V> {
    const [inputs, setInputs] = useState<Record<number, V>>({});

    // Kept in a ref so passing an inline handler doesn't restart the poll loop on every render.
    const onUnauthorizedRef = useRef(onUnauthorized);
    onUnauthorizedRef.current = onUnauthorized;

    useHeldChannel(game, code, 'inputs');

    useEffect(() => {
        // Reset immediately so a round/code change never serves the previous bucket's data
        // until the next read (which would briefly mis-report who has answered).
        setInputs({});
        if (code === null || !active || !hostToken) return;

        let lastSeen = '{}';
        const stop: () => void = watchChannel({
            game,
            code,
            channel: 'inputs',
            intervalMs,
            read: async (signal) => {
                try {
                    const next = await fetchInputs<V>(game, code, round, hostToken, signal);
                    if (signal.aborted) return;
                    const seen = JSON.stringify(next);
                    if (seen === lastSeen) return;
                    lastSeen = seen;
                    setInputs(next);
                } catch (error: unknown) {
                    if (error instanceof RoomAuthError && !signal.aborted) {
                        // Terminal: this token will never be accepted for this room. Stop
                        // hammering the endpoint and hand the decision up (the lobby opens a
                        // fresh room).
                        stop();
                        onUnauthorizedRef.current?.();
                    }
                    throw error;
                }
            },
        });
        return stop;
    }, [game, code, round, active, hostToken, intervalMs]);

    return inputs;
}

/**
 * Host side: publish `state` to the room whenever it changes, so every phone sees the new phase.
 * `rev` is the time of each publish, which survives a host reload, nudged forward when two fall
 * in the same millisecond: phones would take the second for the one they already have. Requires
 * the host token. A lost write is retried until it lands: the next state change may never come if
 * the phones have not seen this one. Pass `enabled: false` to hold publishing.
 */
export function usePublishedState<S>({
    game,
    code,
    state,
    hostToken,
    enabled = true,
}: {
    game: string;
    code: number | null;
    state: S | null;
    hostToken: string | null;
    enabled?: boolean;
}): void {
    const sender = useLatestSender(
        (job: { game: string; code: number; rev: number; state: S; hostToken: string }) =>
            publishState(job.game, job.code, job.rev, job.state, job.hostToken),
    );
    const lastRev = useRef(0);
    useEffect(() => {
        if (code === null || !enabled || state === null || !hostToken) {
            // Whoever publishes next must not be overwritten by a late retry of ours.
            sender.clear();
            return;
        }
        lastRev.current = Math.max(Date.now(), lastRev.current + 1);
        sender.push({ game, code, rev: lastRev.current, state, hostToken });
    }, [sender, game, code, state, hostToken, enabled]);
}

/**
 * Phone side: follow THIS seat's own private slice for a round (proving ownership with the seat
 * token), e.g. the psychic reading Sintonía's secret target. Returns `null` until the host has
 * written one; resets when the round/seat changes so a new round re-fetches. Pass
 * `active: false` to stop reading (e.g. when this phone isn't the one the secret is for).
 */
export function usePrivateState<V>({
    game,
    code,
    round,
    seat,
    seatToken,
    active = true,
    intervalMs = PRIVATE_POLL_MS,
}: {
    game: string;
    code: number | null;
    round: number;
    seat: number | null;
    seatToken: string | null;
    active?: boolean;
    intervalMs?: number;
}): V | null {
    const [value, setValue] = useState<V | null>(null);

    useHeldChannel(game, code, 'private');

    useEffect(() => {
        setValue(null);
        if (code === null || seat === null || !seatToken || !active) return;

        let lastSeen: string | null = null;
        const stop: () => void = watchChannel({
            game,
            code,
            channel: 'private',
            intervalMs,
            read: async (signal) => {
                try {
                    const next = await fetchPrivate<V>(game, code, round, seat, seatToken, signal);
                    if (signal.aborted || next === null) return;
                    const seen = JSON.stringify(next);
                    if (seen === lastSeen) return;
                    lastSeen = seen;
                    setValue(next);
                } catch (error: unknown) {
                    // This seat is not ours any more, and asking again will not change that.
                    if (error instanceof RoomAuthError && !signal.aborted) stop();
                    throw error;
                }
            },
        });
        return stop;
    }, [game, code, round, seat, seatToken, active, intervalMs]);

    return value;
}

/**
 * Host side: publish one seat's private slice (`value` for `seat`, `round`) whenever it
 * changes, so exactly that phone can read it via `usePrivateState`. Requires the host token.
 * Retried until it lands. Pass `enabled: false` (or a null value/seat) to hold publishing.
 */
export function usePublishedPrivate<V>({
    game,
    code,
    round,
    seat,
    value,
    hostToken,
    enabled = true,
}: {
    game: string;
    code: number | null;
    round: number;
    seat: number | null;
    value: V | null;
    hostToken: string | null;
    enabled?: boolean;
}): void {
    const sender = useLatestSender((job: PrivateJob<V>) =>
        publishPrivate(job.game, job.code, job.round, job.seat, job.value, job.hostToken),
    );
    useEffect(() => {
        if (code === null || seat === null || value === null || !enabled || !hostToken) return;
        sender.push({ game, code, round, seat, value, hostToken });
    }, [sender, game, code, round, seat, value, hostToken, enabled]);
}

/**
 * Host side: the same for several seats at once, `{ [seat]: value }`, each phone reading only its
 * own. A seat is written again only when its value (or the round) changes, so `values` may be a
 * new object on every render. Pass `enabled: false` (or null) to hold publishing.
 */
export function usePublishedPrivates<V>({
    game,
    code,
    round,
    values,
    hostToken,
    enabled = true,
}: {
    game: string;
    code: number | null;
    round: number;
    values: Record<number, V> | null;
    hostToken: string | null;
    enabled?: boolean;
}): void {
    const [publisher] = useState(() =>
        createSeatPublisher((job: PrivateJob<V>) =>
            publishPrivate(job.game, job.code, job.round, job.seat, job.value, job.hostToken),
        ),
    );
    useEffect(() => {
        publisher.start();
        return publisher.stop;
    }, [publisher]);
    useEffect(() => {
        if (code === null || values === null || !enabled || !hostToken) return;
        const jobs = new Map<number, PrivateJob<V>>();
        for (const [key, value] of Object.entries(values)) {
            const seat = Number(key);
            jobs.set(seat, { game, code, round, seat, value, hostToken });
        }
        publisher.publish(jobs);
    }, [publisher, game, code, round, values, hostToken, enabled]);
}

/**
 * Phone side: deliver this seat's input for a round, newest value wins, retried until it lands.
 * `failing` is true while it is not getting through, so the screen can say so.
 */
export function useSubmitInput<V>({
    game,
    code,
    seat,
    seatToken,
}: {
    game: string;
    code: number;
    seat: number;
    seatToken: string;
}): { submit: (round: number, value: V) => void; failing: boolean } {
    const [failing, setFailing] = useState(false);
    const sender = useLatestSender(
        (job: {
            game: string;
            code: number;
            round: number;
            seat: number;
            value: V;
            seatToken: string;
        }) => submitInput(job.game, job.code, job.round, job.seat, job.value, job.seatToken),
        { gapMs: INPUT_GAP_MS, onFailing: setFailing },
    );
    const submit = useCallback(
        (round: number, value: V) => sender.push({ game, code, round, seat, value, seatToken }),
        [sender, game, code, seat, seatToken],
    );
    return { submit, failing };
}
