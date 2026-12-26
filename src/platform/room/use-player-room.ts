'use client';

import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomFullError, RoomRejectedError } from './live-client';
import { onRoomClosed } from './room-connections';
import { claimSeat as apiClaimSeat, fetchRoom } from './room-client';
import type { SeatClaim } from './tokens';

/**
 * Phone-side room access: checks that the code names a room and holds a 1-based seat in it. The
 * claim (seat plus the token that proves it) is kept in localStorage by `(game, code)`, so a
 * reload keeps the same seat instead of taking another.
 *
 * A stored seat dies with its room: when the host re-creates it under the same code, the token
 * names nobody. The phone finds out when it submits something, and calls `releaseSeat`.
 */
export interface PlayerRoom {
    /**
     * - `unknown`: the code names no room.
     * - `closed`: it did, and this phone was in it.
     * - `full`: it has no seats left.
     * - `offline`: nobody answered. It keeps trying when the phone comes back.
     */
    status: 'loading' | 'ready' | 'unknown' | 'closed' | 'full' | 'offline';
    seat: number | null;
    /** The token proving ownership of `seat`. */
    seatToken: string | null;
    /** The server rejected this seat (`RoomAuthError`): forget it and claim another. */
    releaseSeat: () => void;
    /** Try the same code again. */
    retry: () => void;
}

/** Waits between tries before telling the player that there is no connection. */
const RETRY_AFTER_MS = [500, 1_500, 3_000];

/**
 * Where THIS device's claim for `(game, code)` lives. Exported because the host device can hold
 * a claim too («Yo también juego»): by sharing the exact key, a host who claims a seat and a
 * phone that claims one are indistinguishable to the rest of the machinery.
 */
export const seatStorageKey = (game: string, code: number) => `quantum:seat:${game}:${code}`;

/** A stored value is a usable claim only when it carries both a seat and a token. */
export const isSeatClaim = (value: unknown): value is SeatClaim =>
    typeof value === 'object' &&
    value !== null &&
    typeof (value as SeatClaim).seat === 'number' &&
    typeof (value as SeatClaim).token === 'string' &&
    (value as SeatClaim).token.length > 0;

/** Claims on their way, so that two askers of the same room do not take two seats. */
const claiming = new Map<string, Promise<SeatClaim>>();

/** This device's seat: the one it already had, or a new one that it remembers. */
const takeSeat = async (game: string, code: number): Promise<SeatClaim> => {
    const key = seatStorageKey(game, code);
    const stored = LocalStorageHelper.getLocalStorageItem<unknown>(key);
    // A stale pre-token entry does not count as a claim.
    if (isSeatClaim(stored)) return stored;
    const pending = claiming.get(key);
    if (pending) return pending;
    const claim = apiClaimSeat(game, code)
        .then((seat) => {
            LocalStorageHelper.setLocalStorageItem(key, seat);
            return seat;
        })
        .finally(() => claiming.delete(key));
    claiming.set(key, claim);
    return claim;
};

export function usePlayerRoom({ game, code }: { game: string; code: number | null }): PlayerRoom {
    const [status, setStatus] = useState<PlayerRoom['status']>(
        code === null ? 'unknown' : 'loading',
    );
    const [claim, setClaim] = useState<SeatClaim | null>(null);
    const [attempt, setAttempt] = useState(0);
    /** The code this phone has been in, to tell a room that ended from one that never was. */
    const wasIn = useRef<number | null>(null);

    const retry = useCallback(() => setAttempt((current) => current + 1), []);

    const releaseSeat = useCallback(() => {
        if (code === null) return;
        LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, code));
        retry();
    }, [game, code, retry]);

    useEffect(() => {
        setClaim(null);
        if (code === null) {
            setStatus('unknown');
            return;
        }

        let cancelled = false;
        let timer: number | undefined;
        setStatus('loading');

        const enter = async (tries: number) => {
            try {
                const taken = await takeSeat(game, code);
                const room = await fetchRoom(game, code);
                if (cancelled) return;
                if (!room) throw new RoomRejectedError('Room not found');
                wasIn.current = code;
                setClaim(taken);
                setStatus('ready');
            } catch (error: unknown) {
                if (cancelled) return;
                if (error instanceof RoomFullError) setStatus('full');
                else if (error instanceof RoomRejectedError) {
                    LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, code));
                    setStatus(wasIn.current === code ? 'closed' : 'unknown');
                } else if (tries < RETRY_AFTER_MS.length) {
                    timer = window.setTimeout(() => void enter(tries + 1), RETRY_AFTER_MS[tries]);
                } else setStatus('offline');
            }
        };
        void enter(0);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [game, code, attempt]);

    useEffect(() => {
        if (status !== 'offline') return;
        const onVisible = () => {
            if (document.visibilityState === 'visible') retry();
        };
        window.addEventListener('online', retry);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.removeEventListener('online', retry);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [status, retry]);

    useEffect(() => {
        if (code === null) return;
        return onRoomClosed(game, code, () => {
            LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, code));
            setClaim(null);
            setStatus('closed');
        });
    }, [game, code]);

    return {
        status,
        seat: claim?.seat ?? null,
        seatToken: claim?.token ?? null,
        releaseSeat,
        retry,
    };
}
