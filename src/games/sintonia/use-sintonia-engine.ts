'use client';

import {
    useLiveInputs,
    usePublishedPrivate,
    usePublishedState,
} from '@/platform/room/use-live-room';
import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { LivePlayer } from '../_shared/live/live-session';
import {
    bucketOf,
    createDealer,
    createGame,
    guessersOf,
    Mode,
    otherTeam,
    PsychicSecret,
    readBet,
    readClue,
    readGuess,
    reducer,
    resolveBet,
    Side,
    SintoniaState,
    soloRounds,
    Team,
    teamMembers,
    median,
} from './domain';
import { SINTONIA_ID } from './manifest';

/** Long enough to see the last needle settle before the phase moves on. */
const SETTLE_MS = 800;

/**
 * Sintonía's engine, with no screen attached: it reads the phones, runs the rules and publishes.
 *
 * It is a hook and not a component because the host device may be showing either the shared board
 * or — when the host plays too — that player's own phone view. The game has to keep running
 * identically behind both.
 */
export function useSintoniaEngine({
    code,
    players,
    hostToken,
}: {
    code: number;
    players: LivePlayer[];
    hostToken: string;
}) {
    const [deal] = useState(createDealer);
    const [game, dispatch] = useReducer(reducer, players, createGame);
    const { phase, turn } = game;
    const nonce = game.deal?.nonce ?? '';

    const inputs = useLiveInputs<unknown>({
        game: SINTONIA_ID,
        code,
        round: bucketOf(turn, phase),
        active: phase === 'clue' || phase === 'guess' || phase === 'bet',
        hostToken,
    });

    const guessers = guessersOf(game);
    const voters = game.mode === 'teams' ? teamMembers(game, otherTeam(game.activeTeam)) : [];

    const dials: Record<number, number> = {};
    const locked: number[] = [];
    if (phase === 'guess') {
        for (const { seat } of guessers) {
            const guess = readGuess(inputs[seat], nonce);
            if (!guess) continue;
            dials[seat] = guess.dial;
            if (guess.locked) locked.push(seat);
        }
    }
    const votes: Record<number, Side> = {};
    if (phase === 'bet') {
        for (const { seat } of voters) {
            const bet = readBet(inputs[seat], nonce);
            if (bet) votes[seat] = bet.side;
        }
    }

    // --- the phones move the game on by themselves ---

    const clue = phase === 'clue' ? readClue(inputs[game.psychic.seat], nonce) : null;
    const card = clue?.card;
    const clueText = clue?.clue;
    useEffect(() => {
        if (card !== undefined && clueText !== undefined) {
            dispatch({ type: 'clue', card, clue: clueText });
        }
    }, [card, clueText]);

    // Keyed by content, not identity: the poll hands over a new object every second, and a timer
    // that restarted with each one could be starved.
    const everyoneLocked = phase === 'guess' && guessers.every(({ seat }) => locked.includes(seat));
    const dialsKey = JSON.stringify(dials);
    useEffect(() => {
        if (!everyoneLocked) return;
        const timer = window.setTimeout(
            () => dispatch({ type: 'closeGuess', dials: JSON.parse(dialsKey) }),
            SETTLE_MS,
        );
        return () => window.clearTimeout(timer);
    }, [everyoneLocked, dialsKey]);

    const side = resolveBet(Object.values(votes));
    const everyoneVoted = phase === 'bet' && voters.every(({ seat }) => votes[seat] !== undefined);
    useEffect(() => {
        if (!everyoneVoted || side === null) return;
        const timer = window.setTimeout(() => dispatch({ type: 'closeBet', side }), SETTLE_MS);
        return () => window.clearTimeout(timer);
    }, [everyoneVoted, side]);

    // --- what the room gets to see ---

    const publicState: SintoniaState = {
        phase,
        mode: game.mode,
        players: game.players,
        teams: game.teams,
        turn,
        round: game.round,
        totalRounds: game.mode === 'solo' ? soloRounds(players.length) : null,
        nonce,
        psychic: game.psychic,
        activeTeam: game.activeTeam,
        suddenDeath: game.suddenDeath !== null,
        spectrum: game.spectrum,
        clue: game.clue,
        ready: phase === 'bet' ? Object.keys(votes).map(Number) : locked,
        teamDial:
            game.mode !== 'teams'
                ? null
                : phase === 'guess'
                  ? median(Object.values(dials))
                  : phase === 'bet'
                    ? median(Object.values(game.dials))
                    : null,
        votes,
        target: phase === 'reveal' ? (game.deal?.target ?? null) : null,
        result: phase === 'reveal' ? game.result : null,
        scores: game.scores,
    };
    // Same reason as above: publish when something CHANGED, not once per poll.
    const publicKey = JSON.stringify(publicState);
    const state = useMemo<SintoniaState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: SINTONIA_ID, code, state, hostToken });

    const secret = useMemo<PsychicSecret | null>(
        () => (game.deal ? { ...game.deal } : null),
        [game.deal],
    );
    const secretIsLive = phase === 'clue' || phase === 'guess' || phase === 'bet';
    usePublishedPrivate({
        game: SINTONIA_ID,
        code,
        round: bucketOf(turn, 'clue'),
        seat: game.psychic.seat,
        value: secretIsLive ? secret : null,
        hostToken,
    });

    const start = useCallback(
        (mode: Mode, teams: Record<number, Team>) =>
            dispatch({ type: 'start', mode, teams, deal: deal() }),
        [deal],
    );
    const skip = useCallback(() => dispatch({ type: 'skip', deal: deal() }), [deal]);
    const next = useCallback(() => dispatch({ type: 'next', deal: deal() }), [deal]);
    const restart = useCallback(() => dispatch({ type: 'restart' }), []);
    /** Stop waiting for whoever hasn't answered. */
    const force = () => {
        if (phase === 'guess') dispatch({ type: 'closeGuess', dials });
        if (phase === 'bet') dispatch({ type: 'closeBet', side });
    };

    return {
        state,
        secret: secretIsLive ? secret : null,
        canForce: phase === 'bet' || Object.keys(dials).length > 0,
        start,
        skip,
        next,
        restart,
        force,
    };
}

export type SintoniaEngine = ReturnType<typeof useSintoniaEngine>;
