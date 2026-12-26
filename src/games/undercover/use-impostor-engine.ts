'use client';

import {
    useLiveInputs,
    usePublishedPrivates,
    usePublishedState,
} from '@/platform/room/use-live-room';
import { useCallback, useEffect, useMemo } from 'react';
import type { LiveSession } from '../_shared/live/live-session';
import { useEngineReducer } from '../_shared/live/use-engine-reducer';
import {
    aliveIn,
    createGame,
    Game,
    ImpostorState,
    nonceOf,
    publicView,
    readDone,
    readGuess,
    readSeen,
    readVote,
    reducer,
    reviveGame,
    rollDeal,
    rollOrder,
    rulesFrom,
    seatsOf,
    secretsOf,
    WordPair,
} from './domain';
import { UNDERCOVER_ID } from './manifest';

/** Long enough to see the last one tick before the phase moves on. */
const SETTLE_MS = 800;
/** Longer for a vote: the last one to vote has no other chance to change their mind. */
const BALLOT_SETTLE_MS = 1_800;
/** The server's rounds are per game, 0 to 999. A hand's id goes in every nonce and secret, so a
 *  table that gets to the thousandth can start the numbers again. */
const CHANNELS = 1_000;

/**
 * Impostor's engine, with no screen attached: it reads the phones, runs the rules and publishes.
 * The host device may be showing the board or, when the host plays, their own phone view.
 */
export function useImpostorEngine(session: LiveSession<WordPair>) {
    const { code, hostToken, players, options, bucket, finish } = session;

    const roll = useCallback(
        (rules: Game['rules']) => {
            const [pair] = options.draw(1);
            const deal = rollDeal(players, pair, rules);
            return { deal, order: rollOrder(seatsOf({ players }), deal.roles) };
        },
        [options, players],
    );
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => {
            const rules = rulesFrom(options.settings);
            const { deal, order } = roll(rules);
            return createGame(players, rules, deal, order);
        },
        revive: reviveGame,
    });
    const { phase, rules, hand, round } = game;
    const channel = bucket(hand % CHANNELS);
    const nonce = nonceOf(game);

    const inputs = useLiveInputs<unknown>({
        game: UNDERCOVER_ID,
        code,
        round: channel,
        active: phase !== 'reveal' && phase !== 'verdict' && phase !== 'end',
        hostToken,
    });

    const alive = aliveIn(game);
    const seen = phase === 'deal' ? alive.filter((seat) => readSeen(inputs[seat], nonce)) : [];
    const votes: Record<number, number> = {};
    if (phase === 'vote') {
        for (const voter of alive) {
            const vote = readVote(inputs[voter], nonce, { voter, candidates: game.candidates });
            if (vote !== null) votes[voter] = vote;
        }
    }

    // --- the phones move the game on by themselves ---

    const everyoneHasSeen = phase === 'deal' && seen.length === alive.length;
    useEffect(() => {
        if (!everyoneHasSeen) return;
        const timer = window.setTimeout(() => dispatch({ type: 'begin' }), SETTLE_MS);
        return () => window.clearTimeout(timer);
    }, [everyoneHasSeen, dispatch]);

    const speaker = phase === 'describe' ? game.order[game.turn] : null;
    const speakerIsDone = speaker !== null && readDone(inputs[speaker], nonce);
    useEffect(() => {
        if (speaker !== null && speakerIsDone) dispatch({ type: 'spoke', seat: speaker });
    }, [speaker, speakerIsDone, dispatch]);

    // Keyed by content, not identity: an unrelated read must not restart the timer.
    const votesKey = JSON.stringify(votes);
    const everyoneVoted = phase === 'vote' && Object.keys(votes).length === alive.length;
    useEffect(() => {
        if (!everyoneVoted) return;
        const timer = window.setTimeout(
            () => dispatch({ type: 'closeVote', nonce, votes: JSON.parse(votesKey) }),
            BALLOT_SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [everyoneVoted, votesKey, nonce, dispatch]);

    const guess =
        phase === 'guess' && game.accused !== null ? readGuess(inputs[game.accused], nonce) : null;
    useEffect(() => {
        if (guess !== null) dispatch({ type: 'guess', text: guess });
    }, [guess, dispatch]);

    useEffect(() => {
        if (phase === 'end') finish({ rounds: round });
    }, [phase, round, finish]);

    // --- what the room gets to see ---

    // Same reason as above: publish when something CHANGED, not on every read.
    const publicKey = JSON.stringify(publicView(game, { channel, seen, votes }));
    const state = useMemo<ImpostorState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: UNDERCOVER_ID, code, state, hostToken });

    const secrets = useMemo(() => secretsOf(game), [game]);
    usePublishedPrivates({ game: UNDERCOVER_ID, code, round: channel, values: secrets, hostToken });

    const next = useCallback(
        () => dispatch({ type: 'next', order: rollOrder(aliveIn(game), game.deal.roles) }),
        [game, dispatch],
    );
    const again = useCallback(
        () => dispatch({ type: 'deal', ...roll(rules) }),
        [roll, rules, dispatch],
    );
    const overrule = useCallback(() => dispatch({ type: 'overrule' }), [dispatch]);
    /** Stop waiting for whoever is stuck, or gone. */
    const force = () => {
        if (phase === 'deal') dispatch({ type: 'begin' });
        if (speaker !== null) dispatch({ type: 'spoke', seat: speaker });
        if (phase === 'vote') dispatch({ type: 'closeVote', nonce, votes });
        if (phase === 'guess') dispatch({ type: 'guess', text: '' });
    };

    return { state, secrets, next, again, overrule, force, toLobby: session.toLobby };
}

export type ImpostorEngine = ReturnType<typeof useImpostorEngine>;
