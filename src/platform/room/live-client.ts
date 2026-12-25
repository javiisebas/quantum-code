/**
 * Browser HTTP client for the live-game channel (`/api/room/[game]/state` + `/input` +
 * `/private`).
 *
 * The host publishes public state and reads every seat's input; phones read the public state
 * and submit their own per-seat input. Host-only calls carry the room's host token; a phone's
 * calls carry its seat token, so the server hands each secret only to who may see it. Named
 * distinctly from the server-side `live-store` functions to keep the two halves unambiguous.
 * Consumed by the `use-live-room` hooks.
 */

import { SERVER_TIME_HEADER, serverClock } from './clock';
import type { StateDoc } from './live-store';
import { HOST_TOKEN_HEADER, SEAT_TOKEN_HEADER } from './tokens';

/**
 * The server understood the request and refused it. Sending the same thing again would be refused
 * again, so this is the one failure not worth retrying.
 */
export class RoomRejectedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RoomRejectedError';
    }
}

/**
 * The capability presented was rejected (401/403). Unlike a dropped request this is TERMINAL:
 * polling again with the same token will fail forever, so callers must distinguish it from the
 * transient failures they are right to swallow.
 *
 * It happens for real: a room outlives its 7-day TTL, the host reloads and re-creates it, and
 * the server mints a NEW host capability — any token persisted from the old room is now dead.
 * Left undetected, the host sits in front of a lobby that never fills, with no error and no way
 * out, while the room it is polling quietly belongs to nobody.
 */
export class RoomAuthError extends RoomRejectedError {
    constructor(message = 'Room capability rejected') {
        super(message);
        this.name = 'RoomAuthError';
    }
}

const isAuthFailure = (status: number): boolean => status === 401 || status === 403;

/** 408 and 429 ask for another try later; every other 4xx is a final answer. */
const isRejection = (status: number): boolean =>
    status >= 400 && status < 500 && status !== 408 && status !== 429;

const assertOk = (res: Response, what: string): void => {
    if (res.ok) return;
    const message = `Failed to ${what}: ${res.status}`;
    if (isAuthFailure(res.status)) throw new RoomAuthError(message);
    if (isRejection(res.status)) throw new RoomRejectedError(message);
    throw new Error(message);
};

/** A write caught by a change of network may never answer, and would hold back the next ones. */
const WRITE_TIMEOUT_MS = 10_000;

const write = async (
    url: string,
    method: 'PUT' | 'POST',
    tokenHeader: Record<string, string>,
    body: object,
    what: string,
): Promise<void> => {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), WRITE_TIMEOUT_MS);
    try {
        const res = await fetch(url, {
            method,
            headers: { 'Content-Type': 'application/json', ...tokenHeader },
            body: JSON.stringify(body),
            signal: controller.signal,
        });
        assertOk(res, what);
    } finally {
        clearTimeout(deadline);
    }
};

/** A read, which also sets this device's idea of the server's time when the answer brings it. */
const read = async (
    url: string,
    what: string,
    { headers, signal }: { headers?: Record<string, string>; signal?: AbortSignal },
): Promise<Response> => {
    const sentAt = Date.now();
    const res = await fetch(url, { headers, signal, cache: 'no-store' });
    const serverTime = res.headers.get(SERVER_TIME_HEADER);
    if (serverTime !== null) serverClock.observe(Number(serverTime), sentAt);
    assertOk(res, what);
    return res;
};

/** GET the room's public live state, or null when nothing has been published yet. */
export const fetchState = async <S>(
    game: string,
    code: number,
    signal?: AbortSignal,
): Promise<StateDoc<S> | null> => {
    const res = await read(
        `/api/room/${encodeURIComponent(game)}/state?code=${code}`,
        'fetch state',
        { signal },
    );
    return (await res.json()) as StateDoc<S> | null;
};

/** PUT the room's public live state (host only). Fire-and-forget friendly. */
export const publishState = async <S>(
    game: string,
    code: number,
    rev: number,
    state: S,
    hostToken: string,
): Promise<void> =>
    write(
        `/api/room/${encodeURIComponent(game)}/state`,
        'PUT',
        { [HOST_TOKEN_HEADER]: hostToken },
        { code, rev, state },
        'publish state',
    );

/** POST this seat's input for a round (proves seat ownership with the seat token). */
export const submitInput = async <V>(
    game: string,
    code: number,
    round: number,
    seat: number,
    value: V,
    seatToken: string,
): Promise<void> =>
    write(
        `/api/room/${encodeURIComponent(game)}/input`,
        'POST',
        { [SEAT_TOKEN_HEADER]: seatToken },
        { code, round, seat, value },
        'submit input',
    );

/** GET every seat's input for a round as `{ [seat]: value }` (host only). */
export const fetchInputs = async <V>(
    game: string,
    code: number,
    round: number,
    hostToken: string,
    signal?: AbortSignal,
): Promise<Record<number, V>> => {
    const res = await read(
        `/api/room/${encodeURIComponent(game)}/input?code=${code}&round=${round}`,
        'fetch inputs',
        { headers: { [HOST_TOKEN_HEADER]: hostToken }, signal },
    );
    const { inputs } = (await res.json()) as { inputs: Record<string, V> };
    // JSON object keys are strings; re-key to numbers for callers.
    const out: Record<number, V> = {};
    for (const [seat, value] of Object.entries(inputs ?? {})) out[Number(seat)] = value;
    return out;
};

/** PUT one seat's PRIVATE value for a round (host only) — a secret shown to exactly one phone. */
export const publishPrivate = async <V>(
    game: string,
    code: number,
    round: number,
    seat: number,
    value: V,
    hostToken: string,
): Promise<void> =>
    write(
        `/api/room/${encodeURIComponent(game)}/private`,
        'PUT',
        { [HOST_TOKEN_HEADER]: hostToken },
        { code, round, seat, value },
        'publish private',
    );

/** GET this seat's own private value for a round (proves seat ownership), or null. */
export const fetchPrivate = async <V>(
    game: string,
    code: number,
    round: number,
    seat: number,
    seatToken: string,
    signal?: AbortSignal,
): Promise<V | null> => {
    const res = await read(
        `/api/room/${encodeURIComponent(game)}/private?code=${code}&round=${round}&seat=${seat}`,
        'fetch private',
        { headers: { [SEAT_TOKEN_HEADER]: seatToken }, signal },
    );
    const { value } = (await res.json()) as { value: V | null };
    return value ?? null;
};

/** GET how many phones are connected to the room right now. */
export const fetchPresence = async (
    game: string,
    code: number,
    signal?: AbortSignal,
): Promise<number> => {
    const res = await read(
        `/api/room/${encodeURIComponent(game)}/presence?code=${code}`,
        'fetch presence',
        { signal },
    );
    const { count } = (await res.json()) as { count: number };
    return count;
};
