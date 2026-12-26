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
import type { Place } from './content';
import {
    createGame,
    isLastHand,
    jurorsOf,
    publicStateOf,
    readAnswers,
    reducer,
    reviveGame,
    rollDeal,
    rulesFrom,
    secretsOf,
    SpyfallState,
} from './domain';
import { SPYFALL_ID } from './manifest';

/** Long enough to see the last vote land before the phase moves on. */
const SETTLE_MS = 800;

/**
 * Spyfall's engine, with no screen attached: it reads the phones, runs the rules and publishes.
 * The host device may be showing the shared board or the host's own phone view, and the game has to
 * keep running identically behind both.
 */
export function useSpyfallEngine(session: LiveSession<Place>) {
    const { code, hostToken, options, bucket, finish } = session;
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => {
            const { players } = session;
            const rules = rulesFrom(options.settings);
            const [place] = options.draw(1);
            return createGame(
                players,
                rules,
                rollDeal({ place, places: options.items, players, rules }),
            );
        },
        revive: reviveGame,
    });
    const { phase, players, rules, endsAt, accusation, round } = game;

    // One channel per hand, for answers and for cards: the nonce tells its steps apart.
    const channel = bucket(game.deals);
    const inputs = useLiveInputs<unknown>({
        game: SPYFALL_ID,
        code,
        round: channel,
        active: phase !== 'reveal' && phase !== 'final',
        hostToken,
    });
    const answers = readAnswers(game, inputs);

    // --- the phones move the game on by themselves ---

    const everyoneReady = phase === 'cards' && answers.ready.length === players.length;
    useEffect(() => {
        if (everyoneReady) dispatch({ type: 'begin', now: serverNow() });
    }, [everyoneReady, dispatch]);

    const { stop, guess } = answers;
    const accuser = answers.accusation?.accuser;
    const accused = answers.accusation?.accused;
    useEffect(() => {
        if (stop !== null) {
            dispatch({ type: 'stop', seat: stop, now: serverNow() });
        } else if (accuser !== undefined && accused !== undefined) {
            dispatch({ type: 'accuse', accuser, accused, now: serverNow() });
        }
    }, [stop, accuser, accused, dispatch]);

    useEffect(() => {
        if (guess !== null) dispatch({ type: 'guess', place: guess });
    }, [guess, dispatch]);

    // Keyed by content, not identity: every read of the inputs hands over a new object, and a
    // timer that restarted with each one could be starved.
    const verdictsKey = JSON.stringify(answers.verdicts);
    // The accuser has nothing to answer, hence the one less.
    const everyoneJudged =
        phase === 'accuse' &&
        accusation !== null &&
        Object.keys(answers.verdicts).length >= jurorsOf(players, accusation).length - 1;
    useEffect(() => {
        if (!everyoneJudged) return;
        const timer = window.setTimeout(
            () =>
                dispatch({
                    type: 'closeAccusation',
                    votes: JSON.parse(verdictsKey),
                    now: serverNow(),
                }),
            SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [everyoneJudged, verdictsKey, dispatch]);

    const votesKey = JSON.stringify(answers.votes);
    const everyoneVoted = phase === 'vote' && Object.keys(answers.votes).length === players.length;
    useEffect(() => {
        if (!everyoneVoted) return;
        const timer = window.setTimeout(
            () => dispatch({ type: 'closeVote', votes: JSON.parse(votesKey) }),
            SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [everyoneVoted, votesKey, dispatch]);

    useEffect(() => {
        if (endsAt === null) return;
        let timer: number | undefined;
        // The server's clock may be corrected meanwhile, so being early means waiting again.
        const check = () => {
            const left = endsAt - serverNow();
            if (left > 0) timer = window.setTimeout(check, left);
            else dispatch({ type: 'timeUp', now: serverNow() });
        };
        check();
        return () => window.clearTimeout(timer);
    }, [endsAt, dispatch]);

    useEffect(() => {
        if (phase === 'final') finish({ rounds: round });
    }, [phase, round, finish]);

    // --- what the room gets to see ---

    const publicKey = JSON.stringify(publicStateOf(game, channel, answers));
    const state = useMemo<SpyfallState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: SPYFALL_ID, code, state, hostToken });

    const { deal } = game;
    const secrets = useMemo(() => secretsOf({ players, deal }), [players, deal]);
    usePublishedPrivates({
        game: SPYFALL_ID,
        code,
        round: channel,
        values: secrets,
        hostToken,
    });

    const roll = useCallback(() => {
        const [place] = options.draw(1);
        return rollDeal({ place, places: options.items, players, rules });
    }, [options, players, rules]);
    const lastHand = isLastHand(game);

    return {
        state,
        secrets,
        lastHand,
        begin: () => dispatch({ type: 'begin', now: serverNow() }),
        callVote: () => dispatch({ type: 'callVote' }),
        redeal: () => dispatch({ type: 'redeal', deal: roll() }),
        next: () => dispatch(lastHand ? { type: 'end' } : { type: 'next', deal: roll() }),
        end: () => dispatch({ type: 'end' }),
        restart: () => dispatch({ type: 'restart', deal: roll() }),
        /** Stop waiting for whoever hasn't answered. */
        force: () => {
            if (phase === 'accuse') {
                dispatch({ type: 'closeAccusation', votes: answers.verdicts, now: serverNow() });
            }
            if (phase === 'vote') dispatch({ type: 'closeVote', votes: answers.votes });
            if (phase === 'guess') dispatch({ type: 'guess', place: null });
        },
        toLobby: session.toLobby,
    };
}

export type SpyfallEngine = ReturnType<typeof useSpyfallEngine>;
