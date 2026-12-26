'use client';

import { serverNow } from '@/platform/room/clock';
import { useLiveInputs, usePublishedState } from '@/platform/room/use-live-room';
import { useCallback, useEffect, useMemo } from 'react';
import type { LiveSession } from '../_shared/live/live-session';
import { useEngineReducer } from '../_shared/live/use-engine-reducer';
import {
    BombaState,
    createGame,
    LOCK_MS,
    PhoneInput,
    readInput,
    reducer,
    reviveGame,
    rollDeal,
    rulesFrom,
    toPublic,
    VETO_GRACE_MS,
    VETO_MS,
    vetoersOf,
    vetoesNeeded,
} from './domain';
import { BOMBA_ID } from './manifest';
import { useDeadline } from './use-deadline';

/** `session.bucket` takes 0–999. A lap later the nonce tells an old input from a new one. */
const BUCKETS = 1_000;

/**
 * La Bomba's engine, with no screen attached: it keeps the fuse, reads the phones, runs the rules
 * and publishes. A hook because the host device may be showing the board or, when the host plays
 * too, that player's own phone view.
 */
export function useBombaEngine(session: LiveSession<string>) {
    const { code, hostToken, options, bucket, finish, players } = session;
    const drawCategory = () => options.draw(1).at(0);
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => {
            const rules = rulesFrom(options.settings);
            const deal = rollDeal({ rules, players, usedSyllables: [], drawCategory });
            return createGame(players, rules, deal, serverNow());
        },
        revive: reviveGame,
    });
    const { phase, nonce, pass, holder, heldSince, passedBy, away } = game;
    const inputRound = bucket(game.turn % BUCKETS);

    // One channel for the whole round: a new one per hand-over would lose time subscribing.
    const inputs = useLiveInputs<unknown>({
        game: BOMBA_ID,
        code,
        round: inputRound,
        active: phase !== 'final',
        hostToken,
    });
    const inputOf = (seat: number): PhoneInput | null => readInput(inputs[seat], nonce);

    // --- the clock ---

    const deal = () => rollDeal({ ...game, drawCategory });
    useDeadline(game.explodesAt, () => dispatch({ type: 'explode', now: serverNow() }));
    useDeadline(game.nextAt, () => {
        const now = serverNow();
        dispatch(phase === 'ready' ? { type: 'begin', now } : { type: 'next', deal: deal(), now });
    });

    // --- the phones ---

    const holderInput = phase === 'playing' ? inputOf(holder) : null;
    const passing = holderInput?.kind === 'pass' && holderInput.pass === pass;
    useEffect(() => {
        if (!passing) return;
        // The button already waits; this is for a phone whose clock runs ahead.
        const wait = Math.min(LOCK_MS, Math.max(0, heldSince + LOCK_MS - serverNow()));
        const timer = window.setTimeout(
            () => dispatch({ type: 'pass', pass, now: serverNow() }),
            wait,
        );
        return () => window.clearTimeout(timer);
    }, [passing, pass, heldSince, dispatch]);

    const vetoes = vetoersOf(game, passedBy).filter(({ seat }) => {
        const input = inputOf(seat);
        return input?.kind === 'veto' && input.pass === pass;
    }).length;
    const needed = vetoesNeeded(game, passedBy);
    const refused = needed !== null && vetoes >= needed;
    useEffect(() => {
        const now = serverNow();
        if (!refused || now > heldSince + VETO_MS + VETO_GRACE_MS) return;
        dispatch({ type: 'veto', pass, now });
    }, [refused, pass, heldSince, dispatch]);

    const returned = game.players.find(({ seat }) => {
        const since = away[seat];
        const input = since === undefined ? null : inputOf(seat);
        return input?.kind === 'back' && input.pass >= since;
    })?.seat;
    useEffect(() => {
        if (returned !== undefined) dispatch({ type: 'back', seat: returned });
    }, [returned, dispatch]);

    useEffect(() => {
        if (phase === 'final') finish({ rounds: game.victims.length });
    }, [phase, game.victims.length, finish]);

    // --- what the room gets to see ---

    // Keyed by content, not identity: publish when something CHANGED, not once per read.
    const publicKey = JSON.stringify(toPublic(game, inputRound, vetoes));
    const state = useMemo<BombaState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: BOMBA_ID, code, state, hostToken });

    /** Go round whoever has left. They are back as soon as their phone says so. */
    const skip = useCallback(
        () => dispatch({ type: 'skip', pass, now: serverNow() }),
        [pass, dispatch],
    );
    const restart = () => dispatch({ type: 'restart', deal: deal(), now: serverNow() });

    return { state, skip, restart, toLobby: session.toLobby };
}

export type BombaEngine = ReturnType<typeof useBombaEngine>;
