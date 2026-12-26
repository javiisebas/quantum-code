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
import { useTimeUp } from '../_shared/live/use-time-up';
import {
    cardsSpent,
    cluesPerPlayer,
    countFlips,
    createGame,
    expectedGivers,
    GiverSecret,
    giversOf,
    hitsOf,
    isLastCard,
    majorityOf,
    makeCard,
    PistaState,
    readInput,
    reducer,
    reviveGame,
    rulesFrom,
    stepOf,
    trackOf,
    wordsPerCard,
} from './domain';
import { PISTA_UNICA_ID } from './manifest';

/** Long enough to see the last answer land before the phase moves on. */
const SETTLE_MS = 800;
/** At zero the phones send whatever is half written: time for that to arrive. */
const GRACE_MS = 2_500;
/** After a reload with the time already over: what the phones said has to be read again first. */
const CATCH_UP_MS = 2_500;

/**
 * Pista única's engine, with no screen attached: it reads the phones, runs the rules and publishes.
 * It keeps running the same behind the shared board and behind the host's own phone view.
 */
export function usePistaEngine(session: LiveSession<string>) {
    const { code, hostToken, options, bucket, finish } = session;
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => {
            const rules = rulesFrom(options.settings);
            const card = makeCard(options.draw(wordsPerCard(rules)));
            return createGame(session.players, rules, card, serverNow());
        },
        revive: reviveGame,
    });
    const { phase, players, rules, guesser, picker, history } = game;
    const { nonce } = game.card;
    const channel = bucket(stepOf(game.turn));

    const inputs = useLiveInputs<unknown>({
        game: PISTA_UNICA_ID,
        code,
        round: channel,
        active: phase !== 'final',
        hostToken,
    });
    const said = (seat: number) => readInput(inputs[seat], nonce);

    // --- what the phones have said in this phase ---

    const givers = giversOf(game);
    const perPlayer = cluesPerPlayer(players.length);
    const clues: Record<number, string[]> = {};
    const flips: Record<number, number[]> = {};
    const ready: number[] = [];
    for (const { seat } of givers) {
        const input = said(seat);
        if (phase === 'clues' && input?.kind === 'clues') {
            clues[seat] = input.clues.slice(0, perPlayer);
            if (clues[seat].length === perPlayer) ready.push(seat);
        }
        if (phase === 'compare' && input?.kind === 'compare') {
            flips[seat] = input.flips;
            if (input.ok) ready.push(seat);
        }
        if (phase === 'result' && input?.kind === 'forgive' && input.yes) ready.push(seat);
    }

    // --- and how that moves the game on ---

    const timeUp = useTimeUp(
        game.endsAt === null ? null : game.endsAt + (phase === 'clues' ? GRACE_MS : 0),
        CATCH_UP_MS,
    );
    const everyoneIn = expectedGivers(game).every(({ seat }) => ready.includes(seat));

    const choice = phase === 'choose' ? said(picker) : null;
    const chosen = choice?.kind === 'pick' && game.card.words[choice.index] ? choice.index : null;
    const picked = chosen ?? (phase === 'choose' && timeUp ? 0 : null);
    useEffect(() => {
        if (picked !== null) dispatch({ type: 'pick', index: picked, now: serverNow() });
    }, [picked, dispatch]);

    const someClue = Object.keys(clues).length > 0;
    const cluesClosing = phase === 'clues' && someClue && (everyoneIn || timeUp);
    // Keyed by content, not identity: a timer that restarted with every read could be starved.
    const cluesKey = JSON.stringify(clues);
    useEffect(() => {
        if (!cluesClosing) return;
        const timer = window.setTimeout(
            () => dispatch({ type: 'closeClues', clues: JSON.parse(cluesKey), now: serverNow() }),
            SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [cluesClosing, cluesKey, dispatch]);

    const compareClosing = phase === 'compare' && (everyoneIn || timeUp);
    const flipsKey = JSON.stringify(flips);
    useEffect(() => {
        if (!compareClosing) return;
        const timer = window.setTimeout(
            () => dispatch({ type: 'closeCompare', flips: JSON.parse(flipsKey) }),
            SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [compareClosing, flipsKey, dispatch]);

    const answer = phase === 'guess' ? said(guesser) : null;
    const guess = answer?.kind === 'guess' ? answer.text : null;
    const passes = answer?.kind === 'pass';
    useEffect(() => {
        if (guess !== null) dispatch({ type: 'guess', text: guess });
        else if (passes) dispatch({ type: 'pass' });
    }, [guess, passes, dispatch]);

    const majority = majorityOf(game);
    const forgiven = phase === 'result' && ready.length >= majority;
    useEffect(() => {
        if (forgiven) dispatch({ type: 'forgive' });
    }, [forgiven, dispatch]);

    const track = trackOf(history);
    const hits = hitsOf(track);
    const rounds = track.length;
    useEffect(() => {
        if (phase === 'final') finish({ rounds, hits });
    }, [phase, rounds, hits, finish]);

    // --- what everybody gets to see ---

    const isOver = phase === 'result' || phase === 'final';
    const publicState: PistaState = {
        phase,
        players,
        nonce,
        channel,
        cards: rules.cards,
        cardNumber: Math.min(rules.cards, cardsSpent(track, rules.cards) + (isOver ? 0 : 1)),
        guesser,
        picker,
        cluesPerPlayer: perPlayer,
        clueSeconds: rules.clueSeconds,
        endsAt: game.endsAt,
        ready,
        majority,
        clues:
            phase === 'guess'
                ? game.clues.flatMap(({ seat, text, kept }) => (kept ? [{ seat, text }] : []))
                : [],
        cancelledCount: phase === 'guess' ? game.clues.filter(({ kept }) => !kept).length : 0,
        track,
        last: phase === 'final' ? null : (history.at(-1) ?? null),
        history: phase === 'final' ? history : [],
    };
    // Same reason as above: publish when something CHANGED, not once per read.
    const publicKey = JSON.stringify(publicState);
    const state = useMemo<PistaState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: PISTA_UNICA_ID, code, state, hostToken });

    // --- and what only the clue givers do ---

    const secrets: Record<number, GiverSecret> = {};
    if (!isOver) {
        const votes = game.clues.map((clue) => ({ ...clue, votes: countFlips(flips, clue.id) }));
        for (const { seat } of givers) {
            secrets[seat] = {
                nonce,
                words: phase === 'choose' ? game.card.words : [],
                word: game.word,
                mine: clues[seat] ?? [],
                clues: phase === 'compare' ? votes : [],
                flips: flips[seat] ?? [],
            };
        }
    }
    usePublishedPrivates({
        game: PISTA_UNICA_ID,
        code,
        round: channel,
        values: isOver ? null : secrets,
        hostToken,
    });

    const redeal = useCallback(
        (type: 'next' | 'skip' | 'swap' | 'restart') =>
            dispatch({
                type,
                card: makeCard(options.draw(wordsPerCard(rules))),
                now: serverNow(),
            }),
        [dispatch, options, rules],
    );
    /** From a finished card to the next one, or to the end of the game. */
    const next = () => (isLastCard(game) ? dispatch({ type: 'end' }) : redeal('next'));
    /** Stop waiting for whoever hasn't answered. */
    const force = () => {
        const now = serverNow();
        if (phase === 'choose') dispatch({ type: 'pick', index: 0, now });
        if (phase === 'clues') dispatch({ type: 'closeClues', clues, now });
        if (phase === 'compare') dispatch({ type: 'closeCompare', flips });
        if (phase === 'guess') dispatch({ type: 'pass' });
    };

    return {
        state,
        /** For the host's own seat: the same slice that its phone would have received. */
        secretFor: (seat: number): GiverSecret | null => secrets[seat] ?? null,
        canForce: phase !== 'clues' || someClue,
        redeal,
        next,
        force,
        toLobby: session.toLobby,
    };
}

export type PistaEngine = ReturnType<typeof usePistaEngine>;
