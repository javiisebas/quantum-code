'use client';

import { Dispatch, useEffect, useReducer, useState } from 'react';
import type { LiveSession } from './live-session';

/**
 * `useReducer` for a live game's engine that saves itself on every change and picks up where it
 * was after a reload. `revive` gets whatever was in storage and returns null if it can't vouch for
 * it. Then the table goes back to the lobby: a game started over here would reuse the channels, and
 * the answers, of the one that was lost. The state has to survive JSON.
 */
export function useEngineReducer<G, A>({
    session,
    reducer,
    create,
    revive,
}: {
    session: Pick<LiveSession, 'saved' | 'save' | 'toLobby'>;
    reducer: (state: G, action: A) => G;
    create: () => G;
    revive: (raw: unknown) => G | null;
}): [G, Dispatch<A>] {
    const [game, dispatch] = useReducer(
        reducer,
        session.saved,
        (raw: unknown): G => (raw === null ? null : revive(raw)) ?? create(),
    );
    const [lost] = useState(() => session.saved !== null && revive(session.saved) === null);
    const { save, toLobby } = session;
    useEffect(() => {
        if (lost) toLobby();
        else save(game);
    }, [lost, save, toLobby, game]);
    return [game, dispatch];
}
