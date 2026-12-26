'use client';

import { serverNow } from '@/platform/room/clock';
import {
    useLiveInputs,
    usePublishedPrivates,
    usePublishedState,
} from '@/platform/room/use-live-room';
import { useCallback, useEffect, useMemo } from 'react';
import type { LiveSession } from '../_shared/live/live-session';
import { useEngineReducer } from '../_shared/live/use-engine-reducer';
import {
    BOARD_SIZE,
    CodenamesState,
    createGame,
    Deal,
    guessersOf,
    nonceOf,
    otherTeam,
    publicState,
    randomTeam,
    readClue,
    readGuess,
    reducer,
    reviveGame,
    rollDeal,
    rulesFrom,
    SpySecret,
    Team,
} from './domain';
import { CODENAMES_ID } from './manifest';

/**
 * How long a finished match waits before showing the whole key. Until then a slip of the finger on
 * the assassin can still be undone; afterwards everybody has seen every colour.
 */
const SETTLE_MS = 7_000;

/** Código Secreto's engine: it reads the phones, runs the rules and publishes. No screen in it. */
export function useCodenamesEngine(session: LiveSession<string>) {
    const { code, hostToken, options, bucket, finish } = session;
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => createGame(session.players, rulesFrom(options.settings)),
        revive: reviveGame,
    });
    const { position, deal, spies, settled, wins } = game;
    const phase = position?.phase ?? 'setup';
    const nonce = nonceOf(game);
    const published = publicState(game, {}, bucket);

    const inputs = useLiveInputs<unknown>({
        game: CODENAMES_ID,
        code,
        round: published.inputRound,
        active: phase === 'clue' || phase === 'guess',
        hostToken,
    });

    // --- the phones move the game on by themselves ---

    const clue =
        position?.phase === 'clue' && deal
            ? readClue(inputs[spies[position.active]], nonce, deal.words, position.revealed)
            : null;
    const clueText = clue?.clue;
    const clueNumber = clue?.number;
    useEffect(() => {
        if (clueText !== undefined && clueNumber !== undefined) {
            dispatch({ type: 'clue', text: clueText, number: clueNumber, now: serverNow() });
        }
    }, [clueText, clueNumber, dispatch]);

    const points: Record<number, number> = {};
    let pressed: { seat: number; card: number } | null = null;
    let passed = false;
    if (position?.phase === 'guess') {
        for (const { seat } of guessersOf(game, position.active)) {
            const guess = readGuess(inputs[seat], nonce, position.revealed);
            if (!guess) continue;
            if (guess.act === 'pass') passed = true;
            if (guess.card === null) continue;
            points[seat] = guess.card;
            if (guess.act === 'uncover') pressed ??= { seat, card: guess.card };
        }
    }
    const pressedSeat = pressed?.seat;
    const pressedCard = pressed?.card;
    useEffect(() => {
        if (pressedSeat !== undefined && pressedCard !== undefined) {
            dispatch({ type: 'uncover', index: pressedCard, seat: pressedSeat, now: serverNow() });
        } else if (passed) {
            dispatch({ type: 'pass', now: serverNow() });
        }
    }, [pressedSeat, pressedCard, passed, dispatch]);

    // --- a finished match ---

    const settle = useCallback(() => dispatch({ type: 'settle' }), [dispatch]);
    useEffect(() => {
        if (phase !== 'final' || settled) return;
        const timer = window.setTimeout(settle, SETTLE_MS);
        return () => window.clearTimeout(timer);
    }, [phase, settled, settle]);

    const matches = wins.red + wins.blue;
    useEffect(() => {
        if (settled) finish({ rounds: matches });
    }, [settled, matches, finish]);

    // --- what the room gets to see ---

    // Published when something CHANGED, not each time the inputs are read.
    const publicKey = JSON.stringify({ ...published, points });
    const state = useMemo<CodenamesState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: CODENAMES_ID, code, state, hostToken });

    const secret: SpySecret | null =
        deal && position && !settled ? { match: deal.nonce, key: deal.key } : null;
    usePublishedPrivates<SpySecret>({
        game: CODENAMES_ID,
        code,
        round: published.secretRound,
        values: secret && { [spies.red]: secret, [spies.blue]: secret },
        hostToken,
    });

    // --- what the host can press ---

    const { rules } = game;
    // The team that went second in a match goes first in the next.
    const first = deal?.first;
    const roll = useCallback(
        (): Deal =>
            rollDeal(options.draw(BOARD_SIZE), first ? otherTeam(first) : randomTeam(), rules),
        [options, first, rules],
    );
    const start = useCallback(
        (teams: Record<number, Team>, chosen: Record<Team, number>) =>
            dispatch({ type: 'start', teams, spies: chosen, deal: roll(), now: serverNow() }),
        [roll, dispatch],
    );
    const rematch = useCallback(
        () => dispatch({ type: 'rematch', deal: roll(), now: serverNow() }),
        [roll, dispatch],
    );
    const uncover = useCallback(
        (index: number) => dispatch({ type: 'uncover', index, seat: null, now: serverNow() }),
        [dispatch],
    );
    const pass = useCallback(() => dispatch({ type: 'pass', now: serverNow() }), [dispatch]);
    const undo = useCallback(() => dispatch({ type: 'undo', now: serverNow() }), [dispatch]);
    const swapSpy = useCallback(() => dispatch({ type: 'swapSpy', now: serverNow() }), [dispatch]);
    const editTeams = useCallback(() => dispatch({ type: 'editTeams' }), [dispatch]);

    return {
        state,
        rules,
        undoKind: game.previous?.kind ?? null,
        start,
        rematch,
        uncover,
        pass,
        undo,
        swapSpy,
        settle,
        editTeams,
        toLobby: session.toLobby,
    };
}

export type CodenamesEngine = ReturnType<typeof useCodenamesEngine>;
