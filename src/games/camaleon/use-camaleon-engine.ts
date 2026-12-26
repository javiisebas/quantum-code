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
import {
    CamaleonState,
    canRedeal,
    createGame,
    isOver,
    pickerOf,
    publicState,
    readChoice,
    readGuess,
    readSaid,
    readVote,
    readWord,
    reducer,
    reviveGame,
    rollDeal,
    rulesFrom,
    secretsOf,
    speakingSeat,
    stepOf,
    topicOf,
} from './domain';
import { CAMALEON_ID } from './manifest';
import type { Topic } from './topic';

/** Long enough to change one's mind, or to see the last mark appear, before the phase moves on. */
const SETTLE_MS = 800;
/** After a reload the votes take a moment to arrive: an expired clock must not close without them. */
const RELOAD_GRACE_MS = 3_000;

/**
 * El Camaleón's engine, with no screen attached: it reads the phones, runs the rules and
 * publishes, the same whether this device shows the board or the host's own player view.
 */
export function useCamaleonEngine(session: LiveSession<Topic>) {
    const { code, hostToken, options, bucket, finish } = session;
    const [openedAt] = useState(serverNow);
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => {
            const rules = rulesFrom(options.settings);
            const topics = options.draw(rules.playerPicks ? 2 : 1);
            return createGame(session.players, rules, rollDeal(topics, session.players, null));
        },
        revive: reviveGame,
    });
    const { phase, turn, hand, players, rules, deal, voteEndsAt } = game;
    const { nonce } = deal;
    const topic = topicOf(game);

    const inputs = useLiveInputs<unknown>({
        game: CAMALEON_ID,
        code,
        round: bucket(stepOf(turn, phase)),
        active: phase === 'pick' || phase === 'clues' || phase === 'vote' || phase === 'guess',
        hostToken,
    });

    const typing = phase === 'clues' && rules.clueMode === 'typed';
    const words: Record<number, string> = {};
    const votes: Record<number, number> = {};
    for (const { seat } of players) {
        if (typing) {
            const word = readWord(inputs[seat], nonce, topic?.words ?? []);
            if (word !== null) words[seat] = word;
        } else if (phase === 'vote') {
            const vote = readVote(inputs[seat], nonce, seat, players);
            if (vote !== null) votes[seat] = vote;
        }
    }
    const ready = Object.keys(typing ? words : votes).map(Number);
    const everyone = ready.length === players.length;

    // --- the phones move the game on by themselves ---

    const choice =
        phase === 'pick' ? readChoice(inputs[pickerOf(game)], nonce, deal.topics.length) : null;
    useEffect(() => {
        if (choice !== null) dispatch({ type: 'pick', choice });
    }, [choice, dispatch]);

    const speaker =
        phase === 'clues' && rules.clueMode === 'aloud'
            ? speakingSeat({ order: deal.order, spoken: game.spoken })
            : null;
    const said = speaker !== null && readSaid(inputs[speaker], nonce);
    useEffect(() => {
        if (said && speaker !== null) dispatch({ type: 'spoke', seat: speaker, now: serverNow() });
    }, [said, speaker, dispatch]);

    // Keyed by content, not identity: every read hands over a new object, and a timer that
    // restarted with each one could be starved.
    const wordsKey = JSON.stringify(words);
    useEffect(() => {
        if (!typing || !everyone) return;
        const timer = window.setTimeout(
            () => dispatch({ type: 'words', words: JSON.parse(wordsKey), now: serverNow() }),
            SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [typing, everyone, wordsKey, dispatch]);

    const votesKey = JSON.stringify(votes);
    useEffect(() => {
        if (phase !== 'vote' || (!everyone && voteEndsAt === null)) return;
        const now = serverNow();
        const closesAt = Math.min(
            everyone ? now + SETTLE_MS : Infinity,
            voteEndsAt === null ? Infinity : Math.max(voteEndsAt, openedAt + RELOAD_GRACE_MS),
        );
        const timer = window.setTimeout(
            () => dispatch({ type: 'closeVote', votes: JSON.parse(votesKey) }),
            Math.max(0, closesAt - now),
        );
        return () => window.clearTimeout(timer);
    }, [phase, everyone, voteEndsAt, openedAt, votesKey, dispatch]);

    const guess = phase === 'guess' ? readGuess(inputs[deal.chameleon], nonce) : null;
    const pointing = guess?.cell ?? null;
    const sure = guess?.sure === true;
    useEffect(() => {
        if (!sure || pointing === null) return;
        const timer = window.setTimeout(
            () => dispatch({ type: 'guess', cell: pointing }),
            SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [sure, pointing, dispatch]);

    useEffect(() => {
        if (phase === 'final') finish({ rounds: hand });
    }, [phase, hand, finish]);

    // --- what the room gets to see ---

    // Same reason as above: publish when something CHANGED, not once per read.
    const publicKey = JSON.stringify(publicState(game, { bucket, ready, pointing }));
    const state = useMemo<CamaleonState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: CAMALEON_ID, code, state, hostToken });

    const secrets = useMemo(() => secretsOf(game), [game]);
    usePublishedPrivates({
        game: CAMALEON_ID,
        code,
        round: state.secretRound,
        values: secrets,
        hostToken,
    });

    // --- what the host can do ---

    const deck = useCallback(
        () => rollDeal(options.draw(rules.playerPicks ? 2 : 1), players, deal.chameleon),
        [options, rules.playerPicks, players, deal.chameleon],
    );
    const over = isOver(game);

    return {
        state,
        secrets,
        over,
        canRedeal: canRedeal(game) && ready.length === 0,
        /** Let chance choose the theme instead of whoever had to. */
        pickForThem: () =>
            dispatch({ type: 'pick', choice: Math.floor(Math.random() * deal.topics.length) }),
        redeal: () => dispatch({ type: 'redeal', deal: deck() }),
        /** Whoever has the floor has spoken, or is not going to. */
        passTurn: () => {
            if (speaker !== null) dispatch({ type: 'spoke', seat: speaker, now: serverNow() });
        },
        /** Stop waiting for whoever hasn't answered. */
        closeWords: () => dispatch({ type: 'words', words, now: serverNow() }),
        closeVote: () => dispatch({ type: 'closeVote', votes }),
        giveUpGuess: () => dispatch({ type: 'guess', cell: null }),
        next: () => dispatch(over ? { type: 'finish' } : { type: 'next', deal: deck() }),
        restart: () => dispatch({ type: 'restart', deal: deck() }),
        toLobby: session.toLobby,
    };
}

export type CamaleonEngine = ReturnType<typeof useCamaleonEngine>;
