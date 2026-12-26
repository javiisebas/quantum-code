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
    allReady,
    answerersOf,
    awayOf,
    clockOf,
    createGame,
    dealHands,
    DrawInput,
    followingOf,
    GarabatoState,
    mixOptions,
    nonceOf,
    PhoneSecret,
    readDrawing,
    readTitle,
    readVote,
    readWant,
    reducer,
    reviveGame,
    rulesFrom,
    sameTitle,
    sketchOf,
    tidyTitle,
} from './domain';
import { GARABATO_ID } from './manifest';

/** Long enough to change one's mind, or to see the last tick appear. */
const SETTLE_MS = 800;
/** Phones send what they have when the time is up; this is how long it may take to arrive. */
const GRACE_MS = 4_000;
/** After a reload, or after the host's device wakes up, to read what the phones had sent. */
const CATCH_UP_MS = 4_000;
/** Channels a game may use. The nonce tells a second lap from the first. */
const CHANNELS = 1_000;

const randomSeed = (): string => Math.random().toString(36).slice(2, 10);

/**
 * Garabato's engine, with no screen attached: it reads the phones, runs the rules and publishes.
 * The host's device may be showing the board or, when the host plays, that player's own phone.
 */
export function useGarabatoEngine(session: LiveSession<string>) {
    const { code, hostToken, options, bucket, finish, players } = session;
    const deal = useCallback(
        () => dealHands(players, options.draw(players.length * 2)),
        [players, options],
    );
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () =>
            createGame({
                players,
                rules: rulesFrom(options.settings, players.length),
                hands: deal(),
                seed: randomSeed(),
                now: serverNow(),
            }),
        revive: reviveGame,
    });
    const { phase, step } = game;
    const nonce = nonceOf(game);
    const inputRound = bucket(step % CHANNELS);
    const sketch = sketchOf(game);

    const inputs = useLiveInputs<unknown>({
        game: GARABATO_ID,
        code,
        round: inputRound,
        active: phase !== 'reveal' && phase !== 'blank',
        hostToken,
    });

    // --- what the phones say in this phase ---

    const answers = useMemo(() => {
        const drawings: Record<number, DrawInput> = {};
        const titles: Record<number, string> = {};
        const taken: Record<number, string> = {};
        const votes: Record<number, number> = {};
        const likes: Record<number, number> = {};
        const wants: Record<number, string> = {};
        for (const { seat } of game.players) {
            const input = inputs[seat];
            if (phase === 'draw') {
                const drawing = readDrawing(input, nonce);
                if (drawing) drawings[seat] = drawing;
            } else if (phase === 'title' && sketch && seat !== sketch.artist) {
                const title = readTitle(input, nonce);
                if (title === null) continue;
                if (sameTitle(title, sketch.title)) taken[seat] = title;
                else titles[seat] = title;
            } else if (phase === 'vote' && sketch) {
                const { artist } = sketch;
                const ballot = readVote(input, nonce, { options: game.options, seat, artist });
                if (ballot && ballot.vote !== null) votes[seat] = ballot.vote;
                if (ballot && ballot.like !== null) likes[seat] = ballot.like;
            } else if (phase === 'final') {
                const want = readWant(input, nonce);
                if (want !== null) wants[seat] = want;
            }
        }
        return { drawings, titles, taken, votes, likes, wants };
    }, [game.players, game.options, phase, nonce, sketch, inputs]);

    const ready = answerersOf(game)
        .map(({ seat }) => seat)
        .filter((seat) =>
            phase === 'draw'
                ? answers.drawings[seat]?.done
                : phase === 'title'
                  ? answers.titles[seat] !== undefined
                  : phase === 'vote' && answers.votes[seat] !== undefined,
        );

    // --- the phones and the clock move the game on by themselves ---

    const close = useCallback(() => {
        const { drawings, titles, votes, likes } = answers;
        const now = serverNow();
        if (phase === 'draw') dispatch({ type: 'closeDraw', step, now, drawings });
        if (phase === 'title' && sketch) {
            dispatch({ type: 'closeTitle', step, now, options: mixOptions(sketch, titles) });
        }
        if (phase === 'vote') dispatch({ type: 'closeVote', step, now, votes, likes });
    }, [answers, phase, step, sketch, dispatch]);

    const everyoneReady = allReady(game, ready);
    const timeUp = useTimeUp(game.endsAt === null ? null : game.endsAt + GRACE_MS, CATCH_UP_MS);
    useEffect(() => {
        if (!everyoneReady && !timeUp) return;
        const timer = window.setTimeout(close, timeUp ? 0 : SETTLE_MS);
        return () => window.clearTimeout(timer);
    }, [everyoneReady, timeUp, close]);

    const { round } = game;
    const drawn = game.sketches.length;
    useEffect(() => {
        if (phase === 'final') finish({ rounds: round, drawings: drawn });
    }, [phase, round, drawn, finish]);

    // --- what the room gets to see ---

    const onShow = phase === 'title' || phase === 'vote' || phase === 'reveal' ? sketch : null;
    const publicState: GarabatoState = {
        phase,
        players: game.players,
        round,
        totalRounds: game.rules.totalRounds,
        inputRound,
        nonce,
        endsAt: game.endsAt,
        clockMs: clockOf(game),
        sketch: onShow && {
            id: onShow.id,
            artist: onShow.artist,
            strokes: onShow.strokes,
            index: game.current - game.roundStart + 1,
            count: drawn - game.roundStart,
        },
        ready,
        away: awayOf(game),
        choices: phase === 'vote' ? game.options.map(({ id, text }) => ({ id, text })) : [],
        reveal:
            phase === 'reveal' && game.verdict ? { ...game.verdict, options: game.options } : null,
        scores: game.scores,
        gallery:
            phase === 'final'
                ? game.sketches.map(({ id, artist, title }) => ({
                      id,
                      artist,
                      title: tidyTitle(title),
                  }))
                : [],
        favourite: game.favourite,
    };
    // Publish when something changed, not on every render.
    const publicKey = JSON.stringify(publicState);
    const state = useMemo<GarabatoState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: GARABATO_ID, code, state, hostToken });

    const secretFor = (seat: number): PhoneSecret | null => {
        if (phase === 'draw') return { kind: 'draw', nonce, hand: game.hands[seat] };
        if (phase === 'final') {
            const wanted = game.sketches.find(({ id }) => id === answers.wants[seat]);
            return wanted
                ? { kind: 'picture', nonce, id: wanted.id, strokes: wanted.strokes }
                : null;
        }
        if (!onShow || phase === 'reveal') return null;
        if (seat === onShow.artist) {
            return {
                kind: 'artist',
                nonce,
                phrase: tidyTitle(onShow.title),
                titles: Object.values(answers.titles),
            };
        }
        if (phase === 'title') {
            return {
                kind: 'title',
                nonce,
                title: answers.titles[seat] ?? null,
                taken: answers.taken[seat] ?? null,
            };
        }
        const mine = game.options.find((option) => option.authors.includes(seat));
        return {
            kind: 'vote',
            nonce,
            mine: mine?.id ?? null,
            vote: answers.votes[seat] ?? null,
            like: answers.likes[seat] ?? null,
        };
    };
    const secrets: Record<number, PhoneSecret> = {};
    for (const { seat } of game.players) {
        const secret = secretFor(seat);
        if (secret) secrets[seat] = secret;
    }
    usePublishedPrivates({
        game: GARABATO_ID,
        code,
        round: inputRound,
        values: secrets,
        hostToken,
    });

    // --- what the host can do ---

    const following = followingOf(game);
    const next = () =>
        dispatch({
            type: 'next',
            step,
            now: serverNow(),
            hands: following === 'round' ? deal() : null,
        });
    const hurry = () => dispatch({ type: 'hurry', step, now: serverNow() });
    const restart = () =>
        dispatch({ type: 'restart', step, now: serverNow(), hands: deal(), seed: randomSeed() });

    return {
        state,
        secrets,
        /** Every drawing by id: this device needs to ask nobody for them. */
        sketches: game.sketches,
        following,
        hurried: game.hurried,
        next,
        hurry,
        restart,
        toLobby: session.toLobby,
    };
}

export type GarabatoEngine = ReturnType<typeof useGarabatoEngine>;
