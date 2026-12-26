'use client';

import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { useCallback, useEffect, useState } from 'react';
import { onRoomClosed } from './room-connections';
import { claimSeat as apiClaimSeat, fetchRoom } from './room-client';
import type { SeatClaim } from './tokens';

/**
 * Phone-side room access: checks that the code names a room and holds a 1-based seat in it. The
 * claim (seat plus the token that proves it) is kept in localStorage by `(game, code)`, so a
 * reload keeps the same seat instead of taking another.
 *
 * A stored seat dies with its room: when the host re-creates it under the same code, the token
 * names nobody. The phone finds out when it submits something, and calls `releaseSeat`.
 */
export interface PlayerRoom {
    status: 'loading' | 'empty' | 'ready';
    seat: number | null;
    /** The token proving ownership of `seat`. */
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

export function usePlayerRoom({ game, code }: { game: string; code: number | null }): PlayerRoom {
    const [status, setStatus] = useState<'loading' | 'empty' | 'ready'>(
        code === null ? 'empty' : 'loading',
    );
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
            setSeat(null);
            setSeatToken(null);
            return;
        }

        let cancelled = false;
        setStatus('loading');

        (async () => {
            try {
                const claim = await takeSeat(game, code);
                const room = await fetchRoom(game, code);
                if (cancelled) return;
                if (!room) {
                    setStatus('empty');
                    return;
                }

                setSeat(claim.seat);
                setSeatToken(claim.token);
                setStatus('ready');
            } catch {
                if (!cancelled) setStatus('empty');
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [game, code, attempt]);

    useEffect(() => {
        setClosed(false);
        if (code === null) return;
        return onRoomClosed(game, code, () => {
            LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, code));
            setClosed(true);
            setStatus('empty');
        });
    }, [game, code]);

    return { status, closed, seat, seatToken, releaseSeat };
}
