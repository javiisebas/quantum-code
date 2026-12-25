/** The room events the platform announces, and what a client may say about its own game. */

/** Events only a host can know about; the server emits the rest itself. */
export const GAME_EVENT_TYPES = ['game.started', 'game.ended'] as const;
export type GameEventType = (typeof GAME_EVENT_TYPES)[number];

export type RoomEventType = 'room.created' | 'room.closed' | GameEventType;

/** Numbers only, so a player's name can never leave the arcade through a webhook. */
export type EventMeta = Record<string, number>;

export interface RoomEvent {
    /** Stable across retries: receivers use it to drop duplicates. */
    id: string;
    type: RoomEventType;
    /** Game id, e.g. 'codenames'. */
    game: string;
    /** Room join code. */
    code: number;
    /** Epoch ms when the event was emitted. */
    at: number;
    meta?: EventMeta;
}

const MAX_META_KEYS = 10;
const META_KEY = /^[a-z][A-Za-z0-9_]{0,23}$/;

export const isGameEventType = (raw: unknown): raw is GameEventType =>
    GAME_EVENT_TYPES.some((type) => type === raw);

export const isEventMeta = (raw: unknown): raw is EventMeta => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
    const entries = Object.entries(raw);
    return (
        entries.length <= MAX_META_KEYS &&
        entries.every(([key, value]) => META_KEY.test(key) && Number.isFinite(value))
    );
};
