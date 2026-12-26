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
    afterNews,
    canRestart,
    collect,
    createGame,
    dayOf,
    isSettled,
    leadsToNight,
    reducer,
    reviveGame,
    rollDeal,
    rulesFrom,
} from './domain';
import { SETTING, WEREWOLF_ID } from './manifest';
import { publicStateOf, secretsOf, type WerewolfState } from './views';

/** Long enough to take back a slip of the finger before the phase moves on. */
const SETTLE_MS = 1_200;
/** After a reload the clock may be over before the answers have been read again. */
const GRACE_MS = 2_500;

/**
 * The narrator: reads the phones, runs the rules and publishes, with no screen attached. A hook
 * because the host's device shows either the shared board or that player's own phone view.
 */
export function useWerewolfEngine(session: LiveSession<string>) {
    const { code, hostToken, players, options, bucket, finish, toLobby } = session;
    const [game, dispatch] = useEngineReducer({
        session,
        reducer,
        create: () => {
            const rules = rulesFrom(options.settings, players.length);
            return createGame(players, rules, rollDeal(players, rules));
        },
        revive: reviveGame,
    });
    const { phase, step, endsAt } = game;

    const inputs = useLiveInputs<unknown>({
        game: WEREWOLF_ID,
        code,
        round: bucket(step),
        active:
            phase === 'cards' ||
            phase === 'night' ||
            phase === 'dawn' ||
            phase === 'debate' ||
            phase === 'vote' ||
            phase === 'hunter',
        hostToken,
    });
    const answers = useMemo(() => collect(game, inputs), [game, inputs]);

    // --- moving on: by itself when everybody is done or time is up, or because the host says so ---

    const advance = useCallback(() => {
        const [question = ''] = leadsToNight(game) ? options.draw(1) : [];
        dispatch({
            type: 'close',
            step: game.step,
            answers,
            roll: Math.random(),
            question,
            now: serverNow(),
        });
    }, [game, answers, options, dispatch]);

    const settled = isSettled(game, answers);
    useEffect(() => {
        if (!settled) return;
        const timer = window.setTimeout(advance, SETTLE_MS);
        return () => window.clearTimeout(timer);
    }, [settled, advance]);

    useEffect(() => {
        if (endsAt === null) return;
        const timer = window.setTimeout(advance, Math.max(GRACE_MS, endsAt - serverNow()));
        return () => window.clearTimeout(timer);
    }, [endsAt, advance]);

    const nights = dayOf(game);
    useEffect(() => {
        if (phase === 'final') finish({ rounds: nights });
    }, [phase, nights, finish]);

    // --- what each screen gets to see ---

    // Keyed by content: reading the phones again must not publish the same thing twice.
    const publicKey = JSON.stringify(publicStateOf(game, answers, bucket));
    const state = useMemo<WerewolfState>(() => JSON.parse(publicKey), [publicKey]);
    usePublishedState({ game: WEREWOLF_ID, code, state, hostToken });

    const secrets = useMemo(() => secretsOf(game, answers), [game, answers]);
    usePublishedPrivates({
        game: WEREWOLF_ID,
        code,
        round: state.secretRound,
        values: secrets,
        hostToken,
    });

    const leave = useCallback((seat: number) => dispatch({ type: 'leave', seat }), [dispatch]);
    const restart = () => {
        if (canRestart(game)) {
            dispatch({ type: 'restart', deal: rollDeal(game.players, game.rules) });
        } else {
            toLobby();
        }
    };

    return {
        state,
        secrets,
        next: afterNews(game),
        narrates: options.settings.flag(SETTING.voice),
        advance,
        leave,
        restart,
        toLobby,
    };
}

export type WerewolfEngine = ReturnType<typeof useWerewolfEngine>;
