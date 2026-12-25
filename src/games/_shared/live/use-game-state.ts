'use client';

import { useLiveState } from '@/platform/room/use-live-room';
import { createContext, useContext, useEffect } from 'react';
import { isLobbyState, LobbyState } from './live-session';

/** Signs this phone up in the roster again. Provided by `<LivePlayerShell>`. */
export const RejoinContext = createContext<(() => void) | null>(null);

/**
 * Phone side: the game's public state, or null while there is no game on — before the first one,
 * and whenever the host goes back to the lobby. Live games use this instead of `useLiveState`.
 */
export function useGameState<S>({ game, code }: { game: string; code: number | null }): S | null {
    const state = useLiveState<S | LobbyState>({ game, code });
    const rejoin = useContext(RejoinContext);
    const inLobby = isLobbyState(state);
    // The lobby may belong to a room re-created since this phone signed up.
    useEffect(() => {
        if (inLobby) rejoin?.();
    }, [inLobby, rejoin]);
    return state === null || isLobbyState(state) ? null : state;
}
