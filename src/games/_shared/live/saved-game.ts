import { isSeatClaim } from '@/platform/room/use-player-room';
import { HostSeat, isLivePlayer, LivePlayer } from './live-session';

/**
 * The game kept on the host's device, so a reload lands back in the middle of it. It has its own
 * storage key: the lobby's entry is rewritten whole every time the room or the host's seat change.
 */
export interface SavedGame {
    version: typeof SAVED_GAME_VERSION;
    code: number;
    epoch: number;
    savedAt: number;
    players: LivePlayer[];
    hostSeat: HostSeat | null;
    /** Opaque here; the game's own `revive` decides whether to trust it. */
    engine: unknown;
}

export const SAVED_GAME_VERSION = 1;
const MAX_AGE_MS = 6 * 60 * 60 * 1_000;
/** Within this, coming back is a reload and not a new evening: resume without asking. */
const RELOAD_MS = 10 * 60 * 1_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const readHostSeat = (value: unknown): HostSeat | null =>
    isSeatClaim(value) && isRecord(value) && typeof value.name === 'string'
        ? { seat: value.seat, token: value.token, name: value.name }
        : null;

/** The saved game for room `code`, or null when it is somebody else's, too old or damaged. */
export const readSavedGame = (
    raw: unknown,
    { code, now }: { code: number; now: number },
): SavedGame | null => {
    if (!isRecord(raw) || raw.version !== SAVED_GAME_VERSION || raw.code !== code) return null;
    const { epoch, savedAt, players, engine } = raw;
    if (typeof savedAt !== 'number' || now - savedAt > MAX_AGE_MS) return null;
    if (typeof epoch !== 'number' || !Number.isSafeInteger(epoch) || epoch < 1) return null;
    if (!Array.isArray(players) || players.length === 0 || !players.every(isLivePlayer)) {
        return null;
    }
    if (engine === null || engine === undefined) return null;
    return {
        version: SAVED_GAME_VERSION,
        code,
        epoch,
        savedAt,
        players,
        hostSeat: readHostSeat(raw.hostSeat),
        engine,
    };
};

export const isRecentGame = (saved: SavedGame, now: number): boolean =>
    now - saved.savedAt <= RELOAD_MS;

/** Decides when an engine state is worth keeping, and when a game starts or ends. */
export interface GameRecorder {
    save: (engine: unknown) => void;
    finish: (meta?: Record<string, number>) => void;
}

export const createGameRecorder = ({
    write,
    clear,
    onRematch,
    onEnd,
}: {
    write: (engine: unknown) => void;
    clear: () => void;
    onRematch: () => void;
    onEnd: (meta?: Record<string, number>) => void;
}): GameRecorder => {
    let latest: unknown = null;
    let over = false;
    return {
        save: (engine) => {
            // Effects may hand over the same final state again; only a NEW one is a rematch.
            if (over && engine === latest) return;
            if (over) {
                over = false;
                onRematch();
            }
            latest = engine;
            write(engine);
        },
        finish: (meta) => {
            if (over) return;
            over = true;
            clear();
            onEnd(meta);
        },
    };
};
