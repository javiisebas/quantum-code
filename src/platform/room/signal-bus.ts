import type { RoomSignal } from './signals';

/**
 * Who is listening to each room, inside this server process.
 *
 * The stores emit here right after a write. It reaches only the listeners of the same process: with
 * several replicas a phone may miss a signal, and its slow poll is what covers that.
 */

const MAX_PER_ROOM = 40; // A full table, the board and the reconnections still closing.
const MAX_PER_PROCESS = 2_000;

type Listener = (signal: RoomSignal) => void;

// On globalThis because Next bundles each route handler apart: a module-level map would give the
// route that writes and the route that streams one bus each.
const globalForBus = globalThis as unknown as {
    __roomSignalBus?: { rooms: Map<string, Set<Listener>>; size: number };
};
const bus = (globalForBus.__roomSignalBus ??= { rooms: new Map(), size: 0 });

const roomKey = (namespace: string, code: number): string => `${namespace}:${code}`;

/** Listen to a room. Returns the way out, or null when there is no room for one more listener. */
export const subscribeToRoom = (
    namespace: string,
    code: number,
    listener: Listener,
): (() => void) | null => {
    const key = roomKey(namespace, code);
    const listeners = bus.rooms.get(key) ?? new Set<Listener>();
    if (listeners.size >= MAX_PER_ROOM || bus.size >= MAX_PER_PROCESS) return null;

    const own: Listener = (signal) => listener(signal);
    listeners.add(own);
    bus.rooms.set(key, listeners);
    bus.size += 1;

    return () => {
        if (!listeners.delete(own)) return;
        bus.size -= 1;
        if (listeners.size === 0) bus.rooms.delete(key);
    };
};

/** Tell everyone listening to a room that something changed. Never throws: the write is done. */
export const emitRoomSignal = (namespace: string, code: number, signal: RoomSignal): void => {
    // A copy, because a listener that finds its connection dead unsubscribes while we iterate.
    for (const listener of [...(bus.rooms.get(roomKey(namespace, code)) ?? [])]) {
        try {
            listener(signal);
        } catch (error: unknown) {
            console.error('A room listener failed:', error);
        }
    }
};
