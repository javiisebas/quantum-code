import { PING_MS, type RoomSignal, type SignalChannel } from './signals';

/**
 * The browser's end of a room's signal channel: one connection shared by everything on the page
 * that follows that room, and the decisions about when to open it, give it up and try again.
 *
 * It knows nothing of React, `EventSource` or the DOM, so it can be tested as a plain machine.
 * Nothing depends on it to work: while it is down, whoever listens polls as often as if it did not
 * exist.
 */

export type ConnectionStatus = 'live' | 'polling' | 'offline';

/** `refresh` means "something may have been missed": read again whatever you follow. */
export type ConnectionNotice = RoomSignal | { type: 'refresh' };

export interface SignalSource {
    close: () => void;
}

export interface SourceHandlers {
    onReady: () => void;
    onPing: () => void;
    onSignal: (signal: RoomSignal) => void;
    onError: () => void;
}

/** Null when this browser has no way to listen. */
export type OpenSource = (
    channels: readonly SignalChannel[],
    handlers: SourceHandlers,
) => SignalSource | null;

export interface SignalConnection {
    /** Ask for a channel to be carried. Returns the way out; the last one closes the connection. */
    join: (channel: SignalChannel) => () => void;
    listen: (listener: (notice: ConnectionNotice) => void) => () => void;
    /** Whether changes are being announced, so polling can slow down. */
    isCalm: () => boolean;
    status: () => ConnectionStatus;
    /** How the page's own requests are doing: it tells a dead network from a dead channel. */
    noteRequest: (ok: boolean) => void;
    /** The page is back in the foreground, or the network is. */
    wake: () => void;
}

/** Two lost pings and a margin. */
const SILENCE_MS = 2 * PING_MS + 5_000;
/** Heard this recently, a connection is still trusted after coming back to the foreground. */
const FRESH_MS = PING_MS + 5_000;
const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 30_000;
/** The server renews every connection now and then: a gap this short is not worth telling. */
const GRACE_MS = 4_000;
/** Outlives a remount or a change of screen, which would otherwise reopen it for nothing. */
const LINGER_MS = 1_000;
const FAILURES_TO_OFFLINE = 2;

type TimerName = 'open' | 'retry' | 'silence' | 'grace' | 'linger';

const createTimers = () => {
    const running = new Map<TimerName, ReturnType<typeof setTimeout>>();
    const clear = (name: TimerName) => {
        clearTimeout(running.get(name));
        running.delete(name);
    };
    return {
        clear,
        has: (name: TimerName) => running.has(name),
        set: (name: TimerName, run: () => void, ms: number) => {
            clear(name);
            running.set(
                name,
                setTimeout(() => {
                    running.delete(name);
                    run();
                }, ms),
            );
        },
        clearAll: () => [...running.keys()].forEach(clear),
    };
};

export const createSignalConnection = ({
    openSource,
    onStatusChange = () => {},
    random = Math.random,
}: {
    openSource: OpenSource;
    onStatusChange?: () => void;
    random?: () => number;
}): SignalConnection => {
    const uses = new Map<SignalChannel, number>();
    const listeners = new Set<(notice: ConnectionNotice) => void>();
    const timers = createTimers();

    /** `closed` is the host closing the room: there is nothing to go back to. */
    let phase: 'idle' | 'connecting' | 'open' | 'waiting' | 'closed' = 'idle';
    let source: SignalSource | null = null;
    /** Tells the current source's events from the late ones of a source already dropped. */
    let generation = 0;
    let carried: SignalChannel[] = [];
    let attempt = 0;
    let heardAt = 0;
    let failures = 0;
    let degraded = false;
    let reported: ConnectionStatus = 'live';

    const status = (): ConnectionStatus => {
        if (!degraded) return 'live';
        return failures >= FAILURES_TO_OFFLINE ? 'offline' : 'polling';
    };

    const report = () => {
        const next = status();
        if (next === reported) return;
        reported = next;
        onStatusChange();
    };

    const recover = () => {
        timers.clear('grace');
        degraded = false;
        report();
    };

    const startGrace = () => {
        if (degraded || timers.has('grace')) return;
        timers.set(
            'grace',
            () => {
                degraded = true;
                report();
            },
            GRACE_MS,
        );
    };

    const notify = (notice: ConnectionNotice) => {
        for (const listener of [...listeners]) listener(notice);
    };

    const dropSource = () => {
        generation += 1;
        source?.close();
        source = null;
        timers.clear('silence');
    };

    const hear = () => {
        heardAt = Date.now();
        timers.set('silence', lose, SILENCE_MS);
    };

    const lose = () => {
        const wasOpen = phase === 'open';
        dropSource();
        phase = 'waiting';
        startGrace();
        // The jitter spreads out a whole room that lost its server at the same instant.
        const delay = Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** attempt);
        attempt += 1;
        timers.set('retry', open, delay * (0.5 + random() / 2));
        if (wasOpen) notify({ type: 'refresh' });
    };

    const open = () => {
        timers.clear('open');
        timers.clear('retry');
        if (uses.size === 0) return;
        dropSource();
        carried = [...uses.keys()];
        phase = 'connecting';
        hear();
        startGrace();

        const own = generation;
        const ifCurrent = (run: () => void) => {
            if (own === generation) run();
        };
        source = openSource(carried, {
            onReady: () =>
                ifCurrent(() => {
                    phase = 'open';
                    hear();
                    recover();
                    notify({ type: 'refresh' });
                }),
            onPing: () =>
                ifCurrent(() => {
                    hear();
                    // Only now, and not on `ready`: a server that greets and hangs up must not
                    // be called back every second.
                    attempt = 0;
                }),
            onSignal: (signal) =>
                ifCurrent(() => {
                    hear();
                    if (signal.type === 'closed') {
                        dropSource();
                        phase = 'closed';
                        recover();
                    }
                    notify(signal);
                }),
            onError: () => ifCurrent(lose),
        });
        if (!source) {
            timers.clear('silence');
            phase = 'waiting';
        }
    };

    const shutDown = () => {
        timers.clearAll();
        dropSource();
        phase = 'idle';
        attempt = 0;
        failures = 0;
        recover();
    };

    return {
        join: (channel) => {
            uses.set(channel, (uses.get(channel) ?? 0) + 1);
            timers.clear('linger');
            const connected = phase === 'open' || phase === 'connecting';
            const stalled = phase === 'waiting' && !timers.has('retry');
            const needsOpening =
                phase === 'idle' || stalled || (connected && !carried.includes(channel));
            // On the next tick, so that everything mounting together shares a single opening.
            if (needsOpening && !timers.has('open')) timers.set('open', open, 0);

            let joined = true;
            return () => {
                if (!joined) return;
                joined = false;
                const left = (uses.get(channel) ?? 1) - 1;
                if (left > 0) uses.set(channel, left);
                else uses.delete(channel);
                if (uses.size === 0) timers.set('linger', shutDown, LINGER_MS);
            };
        },
        listen: (listener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        isCalm: () => phase === 'open' || phase === 'closed',
        status,
        noteRequest: (ok) => {
            failures = ok ? 0 : failures + 1;
            report();
        },
        wake: () => {
            if (phase === 'idle' || uses.size === 0) return;
            const connected = phase === 'open' || phase === 'connecting';
            // A phone that slept keeps a connection that looks open and is long dead.
            if (!connected || Date.now() - heardAt > FRESH_MS) {
                attempt = 0;
                open();
            }
            notify({ type: 'refresh' });
        },
    };
};
