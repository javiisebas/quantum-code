'use client';

import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { useCallback, useEffect, useState } from 'react';
import { RoomAuthError } from './live-client';
import { onRoomClosed } from './room-connections';
import { claimSeat as apiClaimSeat, fetchRoom } from './room-client';
import type { SeatClaim } from './tokens';

/**
 * Player-side room access for phone screens. Fetches the room's shared payload for a
 * code and, for per-player-secret games, claims a stable seat:
 *
 *  - `withSeat: true` → claim a 1-based seat once and persist it (with the seat token that
 *    proves ownership) in localStorage, keyed by `(game, code)`, so a reload keeps the SAME
 *    seat and token instead of consuming a new one. This is what lets Spyfall/Undercover give
 *    each phone its own card and lets a live phone submit input / read its private slice.
 *  - `withSeat: false` (default) → shared-secret games (Codenames): every phone reads the
 *    same payload, no seat needed.
 *
 * The seat token rides the exact same localStorage entry as the seat number, so its lifecycle
 * is unchanged: clearing storage forfeits both and re-claims a fresh seat, exactly as before.
 *
 * A stored seat dies with its room: when the host re-creates it under the same code, the token
 * names nobody. A sealed room says so on the first read, and a fresh seat is claimed here. A live
 * game only finds out when it submits something, and calls `releaseSeat`.
 */
export interface PlayerRoom<T> {
    status: 'loading' | 'empty' | 'ready';
    payload: T | null;
    /** 1-based seat for per-player games; null for shared-secret games. */
    seat: number | null;
    /** The token proving ownership of `seat`; null for shared-secret games. */
    seatToken: string | null;
    /** The server rejected this seat (`RoomAuthError`): forget it and claim another. */
    releaseSeat: () => void;
    /** The host closed the room while this phone was in it. */
    closed: boolean;
}

/**
 * Where THIS device's claim for `(game, code)` lives. Exported because the host device can hold
 * a claim too («Yo también juego»): by sharing the exact key, a host who claims a seat and a
 * phone that claims one are indistinguishable to the rest of the machinery.
 */
export const seatStorageKey = (game: string, code: number) => `quantum:seat:${game}:${code}`;

/** A stored value is a usable claim only when it carries both a seat and a token. */
export const isSeatClaim = (value: unknown): value is SeatClaim =>
    typeof value === 'object' &&
    value !== null &&
    typeof (value as SeatClaim).seat === 'number' &&
    typeof (value as SeatClaim).token === 'string' &&
    (value as SeatClaim).token.length > 0;

/** This device's seat: the one it already had, or a new one that it remembers. */
const takeSeat = async (game: string, code: number): Promise<SeatClaim> => {
    const key = seatStorageKey(game, code);
    const stored = LocalStorageHelper.getLocalStorageItem<unknown>(key);
    // A stale pre-token entry does not count as a claim.
    if (isSeatClaim(stored)) return stored;
    const claim = await apiClaimSeat(game, code);
    LocalStorageHelper.setLocalStorageItem(key, claim);
    return claim;
};

export function usePlayerRoom<T>({
    game,
    code,
    withSeat = false,
}: {
    game: string;
    code: number | null;
    withSeat?: boolean;
}): PlayerRoom<T> {
    const [status, setStatus] = useState<'loading' | 'empty' | 'ready'>(
        code === null ? 'empty' : 'loading',
    );
    const [payload, setPayload] = useState<T | null>(null);
    const [seat, setSeat] = useState<number | null>(null);
    const [seatToken, setSeatToken] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [closed, setClosed] = useState(false);

    const releaseSeat = useCallback(() => {
        if (code === null) return;
        LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, code));
        setAttempt((current) => current + 1);
    }, [game, code]);

    useEffect(() => {
        if (code === null) {
            setStatus('empty');
            setPayload(null);
            setSeat(null);
            setSeatToken(null);
            return;
        }

        let cancelled = false;
        setStatus('loading');

        (async () => {
            try {
                // Claim (or restore) the seat FIRST, so the room read can be seat-scoped: a
                // per-player game then returns only THIS seat's projected slice (gated by its
                // token) instead of the whole payload. Shared games (no seat) read the full room.
                let claim = withSeat ? await takeSeat(game, code) : null;
                if (cancelled) return;

                let data: T | null;
                try {
                    data = await fetchRoom<T>(game, code, claim?.seat, claim?.token);
                } catch (error: unknown) {
                    if (!claim || cancelled || !(error instanceof RoomAuthError)) throw error;
                    LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, code));
                    claim = await takeSeat(game, code);
                    data = await fetchRoom<T>(game, code, claim.seat, claim.token);
                }
                if (cancelled) return;
                if (!data) {
                    setStatus('empty');
                    return;
                }

                setPayload(data);
                setSeat(claim?.seat ?? null);
                setSeatToken(claim?.token ?? null);
                setStatus('ready');
            } catch {
                if (!cancelled) setStatus('empty');
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [game, code, withSeat, attempt]);

    useEffect(() => {
        setClosed(false);
        if (code === null) return;
        return onRoomClosed(game, code, () => {
            LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, code));
            setClosed(true);
            setStatus('empty');
        });
    }, [game, code]);

    return { status, closed, payload, seat, seatToken, releaseSeat };
}
