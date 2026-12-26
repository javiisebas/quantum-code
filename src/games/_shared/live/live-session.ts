import type { SeatClaim } from '@/platform/room/tokens';
import type { GameOptions } from '../options';

/**
 * Shared primitives for LIVE, phase-based games (Chispas, Sintonía…) built on the
 * live-state channel: phones submit input and everyone watches the phases advance.
 */

/**
 * The write-once room payload for a live game. Live games keep no secret in the room
 * payload (all real state lives in the live-store); the payload only has to exist so the
 * 6-digit code resolves, and seats can be claimed. Every live game shares
 * this shape and validator.
 */
export interface LiveRoomPayload {
    kind: 'live';
}

export const LIVE_ROOM_PAYLOAD: LiveRoomPayload = { kind: 'live' };

/**
 * Exactly `{ kind: 'live' }`: anyone with the code can read the room payload, so nothing else
 * may ride in it. Secrets go through the private channel.
 */
export const validateLivePayload = (payload: unknown): boolean =>
    typeof payload === 'object' &&
    payload !== null &&
    (payload as { kind?: unknown }).kind === 'live' &&
    Object.keys(payload).length === 1;

/**
 * The input round reserved for the name roster. Phones write `{ name }` here on join;
 * the host reads it to list joined players. Game rounds use their own (positive) bucket
 * ids, so 0 never collides with gameplay input.
 */
export const ROSTER_ROUND = 0;

/** A joined player: their claimed seat and chosen display name. */
export interface LivePlayer {
    seat: number;
    name: string;
}

export const isLivePlayer = (value: unknown): value is LivePlayer => {
    if (typeof value !== 'object' || value === null) return false;
    const { seat, name } = value as { seat?: unknown; name?: unknown };
    return Number.isInteger(seat) && typeof name === 'string' && name.length > 0;
};

/** The seat the host's own device holds when the host plays too. */
export interface HostSeat extends SeatClaim {
    name: string;
}

/** Everything a live game gets from the lobby once the host presses «Empezar». */
export interface LiveSession<T = unknown> {
    code: number;
    hostToken: string;
    players: LivePlayer[];
    hostSeat: HostSeat | null;
    /** Validated options, with the deck ready to draw from. */
    options: GameOptions<T>;
    /**
     * Number of the input/private channel for step `n` (0–999) of THIS game. Never repeats across
     * the games played in a room, so an answer from an old one cannot be read as new. The engine
     * PUBLISHES it in its state; phones never work it out.
     */
    bucket: (n: number) => number;
    /** The engine state kept on this device, or null when the game is new. */
    saved: unknown;
    save: (engine: unknown) => void;
    /**
     * The game is over: forget it, so a reload doesn't bring it back, and tell the webhook. Call
     * it from an effect once the final state is on screen. Safe to call more than once; a rematch
     * starts being saved again by itself.
     */
    finish: (meta?: Record<string, number>) => void;
    /** Back to the lobby with the same room, seats and options. */
    toLobby: () => void;
}

const BUCKETS_PER_GAME = 1_000;

/** See `LiveSession.bucket`. Epochs start at 1, so round 0 stays the roster's. */
export const bucketsOf =
    (epoch: number) =>
    (n: number): number =>
        epoch * BUCKETS_PER_GAME + n;

/** The server takes rounds below a million; no room lives long enough to meet its own lap. */
const MAX_EPOCH = 999;

/** The epoch after the stored one; anything unreadable counts as none yet. */
export const nextEpoch = (stored: unknown): number =>
    typeof stored === 'number' && Number.isInteger(stored) && stored > 0 && stored < MAX_EPOCH
        ? stored + 1
        : 1;

/**
 * What the room shows while the host is back in the lobby, so the phones leave the game that was
 * on. Games read their state with `useGameState`, which turns it into «no game yet».
 */
export interface LobbyState {
    phase: 'lobby';
    players: LivePlayer[];
}

export const LOBBY_STATE: LobbyState = { phase: 'lobby', players: [] };

export const isLobbyState = (state: unknown): state is LobbyState =>
    typeof state === 'object' &&
    state !== null &&
    (state as { phase?: unknown }).phase === LOBBY_STATE.phase;

/** A single roster submission. */
export interface RosterEntry {
    name: string;
}

/**
 * Build the ordered player list from the raw roster inputs (`{ [seat]: { name } }`),
 * dropping blank names and sorting by seat so the lobby order is stable.
 */
export const rosterFromInputs = (inputs: Record<number, RosterEntry>): LivePlayer[] =>
    Object.entries(inputs)
        .map(([seat, entry]) => ({ seat: Number(seat), name: (entry?.name ?? '').trim() }))
        .filter((player) => Number.isInteger(player.seat) && player.name.length > 0)
        .sort((a, b) => a.seat - b.seat);

/**
 * The roster without the players the host has taken out. The server keeps every name for as long as
 * the room lives, so taking somebody out is the host's own note. It holds for that seat AND name:
 * whoever signs up again under another name is back in.
 */
export const splitRoster = (
    roster: readonly LivePlayer[],
    removed: readonly LivePlayer[],
    ownSeat: number | null,
): { players: LivePlayer[]; removed: LivePlayer[] } => {
    const isOut = ({ seat, name }: LivePlayer) =>
        seat !== ownSeat && removed.some((out) => out.seat === seat && out.name === name);
    return {
        players: roster.filter((player) => !isOut(player)),
        removed: roster.filter(isOut),
    };
};

/** Who was taken out of a room, as the host's device keeps it. */
export interface RemovedPlayers {
    code: number;
    players: LivePlayer[];
}

/** The players taken out of room `code`; a note about another room says nothing about this one. */
export const readRemovedPlayers = (raw: unknown, code: number): LivePlayer[] => {
    if (typeof raw !== 'object' || raw === null) return [];
    const { code: noted, players } = raw as { code?: unknown; players?: unknown };
    return noted === code && Array.isArray(players) ? players.filter(isLivePlayer) : [];
};
