'use client';

import { useLiveState } from '@/platform/room/use-live-room';
import { createContext, useContext, useEffect, useRef } from 'react';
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
    const isGone = state === null;
    const wasThere = useRef(false);
    // The lobby may belong to a room re-created since this phone signed up, and a state that
    // disappears to one that was closed without this phone hearing it. Signing up again tells.
    useEffect(() => {
        if (inLobby || (isGone && wasThere.current)) rejoin?.();
        wasThere.current = !isGone;
    }, [inLobby, isGone, rejoin]);
    return state === null || isLobbyState(state) ? null : state;
}
