import { openEventSource } from './event-source';
import { RoomRejectedError } from './live-client';
import { createRefresher } from './refresher';
import {
    createSignalConnection,
    type ConnectionNotice,
    type ConnectionStatus,
    type SignalConnection,
} from './signal-connection';
import type { SignalChannel } from './signals';

/** This tab's signal connections, one per room, and how the hooks follow a channel through them. */

const connections = new Map<string, SignalConnection>();
const statusListeners = new Set<() => void>();
let watchingBrowser = false;

const publishStatus = () => {
    for (const listener of [...statusListeners]) listener();
};

const wakeAll = () => {
    for (const connection of connections.values()) connection.wake();
};

const watchBrowser = () => {
    if (watchingBrowser || typeof window === 'undefined') return;
    watchingBrowser = true;
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') wakeAll();
    });
    window.addEventListener('pageshow', wakeAll);
    window.addEventListener('online', () => {
        publishStatus();
        wakeAll();
    });
    window.addEventListener('offline', publishStatus);
};

const connectionFor = (game: string, code: number): SignalConnection => {
    watchBrowser();
    const key = `${game}:${code}`;
    const existing = connections.get(key);
    if (existing) return existing;
    const connection = createSignalConnection({
        openSource: (channels, handlers) => openEventSource(game, code, channels, handlers),
        onStatusChange: publishStatus,
    });
    connections.set(key, connection);
    return connection;
};

/** How this tab is hearing from its rooms: the worst of its connections. */
export const connectionStatus = (): ConnectionStatus => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    const all = [...connections.values()].map((connection) => connection.status());
    if (all.includes('offline')) return 'offline';
    return all.includes('polling') ? 'polling' : 'live';
};

export const onConnectionStatus = (listener: () => void): (() => void) => {
    watchBrowser();
    statusListeners.add(listener);
    return () => {
        statusListeners.delete(listener);
    };
};

/**
 * Keep a channel open without reading it yet. A screen that will need it in a later phase holds
 * it from the start, so that the phase change does not have to reopen the connection.
 */
export const holdChannel = (game: string, code: number, channel: SignalChannel): (() => void) =>
    connectionFor(game, code).join(channel);

/**
 * Read something now and again whenever its channel says it changed, polling behind in case the
 * signals fail. Returns the way out.
 */
export const watchChannel = ({
    game,
    code,
    channel,
    intervalMs,
    read,
    isKnown = () => false,
}: {
    game: string;
    code: number;
    channel: SignalChannel;
    intervalMs: number;
    /** Must reject when it fails, and leave everything alone once `signal` is aborted. */
    read: (signal: AbortSignal) => Promise<void>;
    /** Lets a signal about something already read go by. */
    isKnown?: (notice: ConnectionNotice) => boolean;
}): (() => void) => {
    const connection = connectionFor(game, code);
    let stopped = false;

    const refresher = createRefresher({
        intervalMs,
        isCalm: connection.isCalm,
        read: async (signal) => {
            try {
                await read(signal);
                if (!stopped) connection.noteRequest(true);
            } catch (error: unknown) {
                // A refusal is still an answer: the network is fine.
                if (!stopped) connection.noteRequest(error instanceof RoomRejectedError);
                throw error;
            }
        },
    });
    const leave = connection.join(channel);
    const unlisten = connection.listen((notice) => {
        const concerns =
            notice.type === channel || notice.type === 'refresh' || notice.type === 'closed';
        if (concerns && !isKnown(notice)) refresher.request();
    });
    refresher.request();

    return () => {
        stopped = true;
        refresher.stop();
        unlisten();
        leave();
    };
};

/** Hear that the host has closed the room. Returns the way out. */
export const onRoomClosed = (game: string, code: number, listener: () => void): (() => void) =>
    connectionFor(game, code).listen((notice) => {
        if (notice.type === 'closed') listener();
    });
