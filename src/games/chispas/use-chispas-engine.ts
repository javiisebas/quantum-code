'use client';

import { serverNow } from '@/platform/room/clock';
import {
    useLiveInputs,
    usePublishedPrivates,
    usePublishedState,
} from '@/platform/room/use-live-room';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LiveSession } from '../_shared/live/live-session';
import { useEngineReducer } from '../_shared/live/use-engine-reducer';
import { useTimeUp } from '../_shared/live/use-time-up';
import {
    Ballots,
    buildAnswers,
    CheerInput,
    ChispasState,
    createGame,
    isLastRound,
    ownAnswer,
    OwnSecret,
    phaseNonce,
    picksNeeded,
    readCheer,
    readVote,
    readWrite,
    reducer,
    reviveGame,
    rollDeal,
    rulesFrom,
    stepOf,
    VOTE_SECONDS,
} from './domain';
import { CHISPAS_ID } from './manifest';

/** After the last one is in: room to regret a typo, and for the table to look up. */
const SETTLE_MS = 2_000;
/** Past the deadline, for what the phones send at the very last second to arrive. */
const GRACE_MS = 2_500;
/** After a reload or a nap the answers take a moment to be read: don't close on an empty table. */
const WARM_UP_MS = 5_000;

/**
 * Chispas' engine, with no screen attached: it reads the phones, runs the rules and publishes. A
 * hook and not a component, because the host device may be showing the board or, when the host
 * plays too, that player's own phone view.
 */
export function useChispasEngine(session: LiveSession<string>) {
    const { code, hostToken, options, bucket, finish } = session;
    const deal = useCallback(() => rollDeal(options.draw(1)), [options]);
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => createGame(session.players, rulesFrom(options.settings), deal(), serverNow()),
        revive: reviveGame,
    });
    const { phase, players, round, rules, answers, away } = game;
    const inputRound = bucket(stepOf(game.turn, phase));
    const nonce = phaseNonce(game);
    const table = players.length;

    const inputs = useLiveInputs<unknown>({
        game: CHISPAS_ID,
        code,
        round: inputRound,
        active: phase !== 'final',
        hostToken,
    });

    // --- what the phones say ---

    const texts: Record<number, string> = {};
    const ballots: Ballots = {};
    const cheers: Record<number, CheerInput> = {};
    const ready: number[] = [];
    const writing: number[] = [];
    for (const { seat } of players) {
        if (phase === 'write') {
            const written = readWrite(inputs[seat], nonce);
            if (!written?.text) continue;
            texts[seat] = written.text;
            (written.done ? ready : writing).push(seat);
        } else if (phase === 'vote') {
            const own = ownAnswer(answers, seat);
            const vote = readVote(inputs[seat], nonce, answers, own, table);
            if (!vote || vote.picks.length === 0) continue;
            ballots[seat] = vote.picks;
            if (vote.picks.length >= picksNeeded(table, answers, own)) ready.push(seat);
        } else if (phase === 'reveal') {
            const cheer = readCheer(inputs[seat], nonce);
            if (cheer) cheers[seat] = cheer;
        }
    }
    const received = phase === 'write' ? texts : ballots;
    const waitingFor = players.filter(
        ({ seat }) => !ready.includes(seat) && (!away.includes(seat) || seat in received),
    );

    // --- the phones move the game on by themselves ---

    // Keyed by content, not identity: each read hands over a new object, and a timer that
    // restarted with each one could be starved.
    const receivedKey = JSON.stringify(received);
    const close = useCallback(() => {
        const now = serverNow();
        if (phase === 'write') {
            dispatch({
                type: 'closeWrite',
                answers: buildAnswers(players, JSON.parse(receivedKey)),
                now,
            });
        }
        if (phase === 'vote') {
            dispatch({ type: 'closeVote', ballots: JSON.parse(receivedKey), now });
        }
    }, [phase, players, receivedKey, dispatch]);

    const everyoneIn = ready.length > 0 && waitingFor.length === 0;
    useEffect(() => {
        if (!everyoneIn) return;
        const timer = window.setTimeout(close, SETTLE_MS);
        return () => window.clearTimeout(timer);
    }, [everyoneIn, close]);

    const [warmAt] = useState(() => serverNow() + WARM_UP_MS);
    const { endsAt } = game;
    const outOfTime = useTimeUp(
        endsAt === null ? null : Math.max(endsAt + GRACE_MS, warmAt),
        WARM_UP_MS,
    );
    useEffect(() => {
        if (outOfTime) close();
    }, [outOfTime, close]);

    useEffect(() => {
        if (phase === 'final') finish({ rounds: round });
    }, [phase, round, finish]);

    // --- what the room gets to see ---

    const publicState: ChispasState = {
        phase,
        players,
        round,
        totalRounds: rules.rounds,
        nonce,
        inputRound,
        prompt: game.prompt,
        target: game.target,
        endsAt,
        seconds: endsAt === null ? 0 : phase === 'vote' ? VOTE_SECONDS : rules.writeSeconds,
        ready,
        writing,
        away,
        options: phase === 'vote' ? answers.map(({ id, text }) => ({ id, text })) : [],
        result: phase === 'reveal' ? game.result : [],
        revealAt: game.revealAt,
        scores: game.scores,
        best: phase === 'final' ? game.best : null,
    };
    // Same reason as above: publish when something CHANGED, not once per read.
    const publicKey = JSON.stringify(publicState);
    const state = useMemo<ChispasState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: CHISPAS_ID, code, state, hostToken });

    const secrets: Record<number, OwnSecret> = {};
    if (phase === 'vote') {
        for (const { seat } of players) {
            secrets[seat] = { nonce, own: ownAnswer(answers, seat) };
        }
    }
    usePublishedPrivates({
        game: CHISPAS_ID,
        code,
        round: inputRound,
        values: phase === 'vote' ? secrets : null,
        hostToken,
    });

    return {
        state,
        secrets,
        cheers,
        /** Something has come in, so there is something to go on with. */
        canClose: Object.keys(received).length > 0,
        /** Stop waiting for whoever is missing. */
        close,
        swap: () => dispatch({ type: 'swap', deal: deal(), now: serverNow() }),
        showAll: () => dispatch({ type: 'showAll' }),
        next: () =>
            dispatch(
                isLastRound(game)
                    ? { type: 'end' }
                    : { type: 'next', deal: deal(), now: serverNow() },
            ),
        restart: () => dispatch({ type: 'restart', deal: deal(), now: serverNow() }),
        toLobby: session.toLobby,
    };
}

export type ChispasEngine = ReturnType<typeof useChispasEngine>;
