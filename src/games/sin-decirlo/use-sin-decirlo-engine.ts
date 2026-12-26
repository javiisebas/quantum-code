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
import type { Card } from './content';
import {
    afterTurn,
    cardsWanted,
    createGame,
    currentCard,
    dealtCards,
    GRACE_MS,
    LOW_HAND,
    newNonce,
    otherTeam,
    Outcome,
    readBuzzes,
    readGo,
    readMarks,
    readReview,
    reducer,
    reviveGame,
    rulesFrom,
    SinDecirloState,
    stepOf,
    Team,
    teamMembers,
    totalRounds,
    TurnSecret,
} from './domain';
import { SIN_DECIRLO_ID } from './manifest';

/** What a host coming back after the bell waits for the marks sent while it was away. */
const CATCH_UP_MS = 4_000;

/**
 * Sin decirlo's engine, with no screen attached: it reads the phones, runs the rules and publishes.
 * A hook and not a component because the host device may be showing the shared board or, when the
 * host plays too, that player's own phone view.
 */
export function useSinDecirloEngine(session: LiveSession<Card>) {
    const { code, hostToken, options, bucket, finish } = session;
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => createGame(session.players, rulesFrom(options.settings)),
        revive: reviveGame,
    });
    const { phase, turn, round, nonce, rules, describer, hand, plays, endsAt } = game;
    const inputRound = bucket(stepOf(turn, phase));
    const secretRound = bucket(stepOf(turn, 'ready'));

    const inputs = useLiveInputs<unknown>({
        game: SIN_DECIRLO_ID,
        code,
        round: inputRound,
        active: phase === 'ready' || phase === 'play' || phase === 'review',
        hostToken,
    });
    const fromDescriber = inputs[describer.seat];
    const rivals = teamMembers(game, otherTeam(game.activeTeam));

    // --- the phones move the game on by themselves ---

    const wantsToGo = phase === 'ready' && readGo(fromDescriber, nonce);
    useEffect(() => {
        if (wantsToGo) dispatch({ type: 'go', now: serverNow() });
    }, [wantsToGo, dispatch]);

    // Keyed by content: the poll hands over a new object every time anybody sends anything.
    const marksKey = JSON.stringify(phase === 'play' ? readMarks(fromDescriber, nonce) : null);
    useEffect(() => {
        const input = readMarks(JSON.parse(marksKey), nonce);
        if (input) dispatch({ type: 'marks', marks: input.marks, pardons: input.pardons });
    }, [marksKey, nonce, dispatch]);

    // `plays` is a dependency because a buzz can arrive before the mark that brings its card up.
    const buzzesKey = JSON.stringify(
        phase === 'play' ? rivals.flatMap(({ seat }) => readBuzzes(inputs[seat], nonce)) : [],
    );
    useEffect(() => {
        dispatch({ type: 'buzz', buzzes: JSON.parse(buzzesKey) });
    }, [buzzesKey, plays, dispatch]);

    // Tried again with every card: a draw from a small deck may bring only cards already in hand.
    const current = currentCard(plays);
    const runningLow = phase === 'play' && hand.length - current < LOW_HAND;
    useEffect(() => {
        if (runningLow) dispatch({ type: 'topUp', fresh: options.draw(LOW_HAND) });
    }, [runningLow, current, hand.length, options, dispatch]);

    const timeUp = useTimeUp(endsAt === null ? null : endsAt + GRACE_MS, CATCH_UP_MS);
    const outOfCards = phase === 'play' && current >= hand.length;
    const closeTurn = useCallback(() => dispatch({ type: 'close' }), [dispatch]);
    useEffect(() => {
        if (timeUp) closeTurn();
    }, [timeUp, closeTurn]);
    // Not at once: the top-up may be on its way, and only a deck with nothing left ends the turn.
    useEffect(() => {
        if (!outOfCards) return;
        const timer = window.setTimeout(closeTurn, GRACE_MS);
        return () => window.clearTimeout(timer);
    }, [outOfCards, closeTurn]);

    const correction = phase === 'review' ? readReview(fromDescriber, nonce) : null;
    const correctionKey = JSON.stringify(correction);
    useEffect(() => {
        const input = readReview(JSON.parse(correctionKey), nonce);
        if (input) dispatch({ type: 'review', outcomes: input.outcomes, rev: input.rev });
    }, [correctionKey, nonce, dispatch]);

    const next = useCallback(() => {
        const fresh = afterTurn(game) ? options.draw(cardsWanted(game)) : [];
        dispatch({ type: 'next', nonce: newNonce(), fresh });
    }, [game, options, dispatch]);
    // Only once the corrections that came with it have been counted.
    const confirmed = correction !== null && correction.done && correction.rev <= game.reviewRev;
    useEffect(() => {
        if (confirmed) next();
    }, [confirmed, next]);

    useEffect(() => {
        if (phase === 'final') finish({ rounds: round });
    }, [phase, round, finish]);

    // --- what the room gets to see ---

    const publicState: SinDecirloState = {
        phase,
        players: game.players,
        teams: game.teams,
        nonce,
        round,
        totalRounds: totalRounds(game),
        goal: rules.points,
        tieBreak: game.tieBreak,
        activeTeam: game.activeTeam,
        describer,
        seconds: rules.seconds,
        passes: rules.passes,
        endsAt,
        inputRound,
        secretRound,
        plays: phase === 'play' ? plays : [],
        review:
            phase === 'review'
                ? game.review.map((outcome, card) => ({ word: hand[card].word, outcome }))
                : [],
        reviewRev: game.reviewRev,
        scores: game.scores,
        hits: phase === 'final' ? game.hits : {},
    };
    const publicKey = JSON.stringify(publicState);
    const state = useMemo<SinDecirloState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: SIN_DECIRLO_ID, code, state, hostToken });

    // Dealt before the clock starts, so the first card is already there when it does.
    const secretIsLive = phase === 'ready' || phase === 'play';
    const dealt = dealtCards(game).length;
    const secret = useMemo<TurnSecret | null>(
        () =>
            secretIsLive
                ? {
                      nonce,
                      cards: hand.slice(0, dealt).map(({ word, forbidden }) => ({
                          word,
                          forbidden: forbidden.slice(0, rules.forbidden),
                      })),
                  }
                : null,
        [secretIsLive, nonce, hand, dealt, rules.forbidden],
    );
    const seats = [describer, ...rivals].map(({ seat }) => seat).join();
    const secrets = useMemo<Record<number, TurnSecret> | null>(
        () => secret && Object.fromEntries(seats.split(',').map((seat) => [Number(seat), secret])),
        [secret, seats],
    );
    usePublishedPrivates({
        game: SIN_DECIRLO_ID,
        code,
        round: secretRound,
        values: secrets,
        hostToken,
    });

    return {
        state,
        rules,
        secretOf: (seat: number): TurnSecret | null => secrets?.[seat] ?? null,
        start: (teams: Record<number, Team>) =>
            dispatch({
                type: 'start',
                teams,
                nonce: newNonce(),
                fresh: options.draw(cardsWanted(game)),
            }),
        skip: () =>
            dispatch({
                type: 'skip',
                nonce: newNonce(),
                fresh: options.draw(cardsWanted(game)),
            }),
        closeTurn,
        pardon: (card: number) => dispatch({ type: 'pardon', card }),
        review: (outcomes: Outcome[]) => dispatch({ type: 'review', outcomes }),
        next,
        restart: () => dispatch({ type: 'restart' }),
        toLobby: session.toLobby,
    };
}

export type SinDecirloEngine = ReturnType<typeof useSinDecirloEngine>;
