import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    createSignalConnection,
    type ConnectionNotice,
    type SignalConnection,
    type SourceHandlers,
} from './signal-connection';
import type { SignalChannel } from './signals';

interface FakeSource extends SourceHandlers {
    channels: readonly SignalChannel[];
    closed: boolean;
}

/** `random: 1` makes every retry wait exactly its nominal time. */
const setUp = ({ supported = true }: { supported?: boolean } = {}) => {
    const sources: FakeSource[] = [];
    const notices: ConnectionNotice[] = [];
    const statuses: string[] = [];
    const connection: SignalConnection = createSignalConnection({
        random: () => 1,
        onStatusChange: () => statuses.push(connection.status()),
        openSource: (channels, handlers) => {
            if (!supported) return null;
            const source: FakeSource = { ...handlers, channels, closed: false };
            sources.push(source);
            return {
                close: () => {
                    source.closed = true;
                },
            };
        },
    });
    connection.listen((notice) => notices.push(notice));
    const last = (): FakeSource => {
        const source = sources.at(-1);
        if (!source) throw new Error('nothing was opened');
        return source;
    };
    /** Join and get to the point where signals flow. */
    const connect = (channel: SignalChannel = 'state') => {
        const leave = connection.join(channel);
        vi.advanceTimersByTime(0);
        last().onReady();
        notices.length = 0;
        return leave;
    };
    const openOnes = () => sources.filter((source) => !source.closed).length;
    return { connection, sources, notices, statuses, last, connect, openOnes };
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
});
afterEach(() => vi.useRealTimers());

describe('opening and sharing', () => {
    it('opens once for everything that mounts together, with all its channels', () => {
        const { connection, sources } = setUp();
        connection.join('state');
        connection.join('private');
        connection.join('state');
        vi.advanceTimersByTime(0);
        expect(sources.map((source) => source.channels)).toEqual([['state', 'private']]);
    });

    it('is calm, and asks for everything to be read, only from ready on', () => {
        const { connection, notices, last } = setUp();
        connection.join('state');
        vi.advanceTimersByTime(0);
        expect(connection.isCalm()).toBe(false);
        expect(notices).toEqual([]);
        last().onReady();
        expect(connection.isCalm()).toBe(true);
        expect(notices).toEqual([{ type: 'refresh' }]);
    });

    it('passes the signals on', () => {
        const { connect, notices, last } = setUp();
        connect();
        last().onSignal({ type: 'state', rev: 3 });
        expect(notices).toEqual([{ type: 'state', rev: 3 }]);
    });

    it('reopens for a channel it was not carrying, leaving a single connection', () => {
        const { connection, connect, sources, last, openOnes } = setUp();
        connect('inputs');
        connection.join('presence');
        vi.advanceTimersByTime(0);
        expect(last().channels).toEqual(['inputs', 'presence']);
        expect(sources).toHaveLength(2);
        expect(openOnes()).toBe(1);
    });

    it('survives a StrictMode remount without reopening', () => {
        const { connection, sources } = setUp();
        connection.join('state')();
        connection.join('state');
        vi.advanceTimersByTime(5_000);
        expect(sources).toHaveLength(1);
        expect(sources[0].closed).toBe(false);
    });

    it('closes when the last one leaves, and leaves no timer behind', () => {
        const { connection, connect, openOnes } = setUp();
        const leave = connect();
        const other = connection.join('state');
        leave();
        leave();
        vi.advanceTimersByTime(2_000);
        expect(openOnes()).toBe(1);
        other();
        vi.advanceTimersByTime(2_000);
        expect(openOnes()).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
        connection.wake();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('leaves no timer behind when everyone goes while it was retrying', () => {
        const { connect, last, sources } = setUp();
        const leave = connect();
        last().onError();
        leave();
        vi.advanceTimersByTime(60_000);
        expect(sources).toHaveLength(1);
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('losing it and coming back', () => {
    it('goes back to fast polling at once when it is cut', () => {
        const { connection, connect, notices, last } = setUp();
        connect();
        last().onError();
        expect(connection.isCalm()).toBe(false);
        expect(notices).toEqual([{ type: 'refresh' }]);
    });

    it('gives up after 35 s of silence, and pings keep it alive', () => {
        const { connection, connect, last } = setUp();
        connect();
        for (let i = 0; i < 10; i += 1) {
            vi.advanceTimersByTime(15_000);
            last().onPing();
        }
        vi.advanceTimersByTime(34_999);
        expect(connection.isCalm()).toBe(true);
        vi.advanceTimersByTime(1);
        expect(connection.isCalm()).toBe(false);
    });

    it('waits longer each time, up to 30 s', () => {
        const { connection, sources, last } = setUp();
        connection.join('state');
        vi.advanceTimersByTime(0);
        for (const wait of [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]) {
            const before = sources.length;
            last().onError();
            vi.advanceTimersByTime(wait - 1);
            expect(sources).toHaveLength(before);
            vi.advanceTimersByTime(1);
            expect(sources).toHaveLength(before + 1);
        }
    });

    it('does not trust a server that greets and hangs up, until it pings', () => {
        const { connection, sources, last } = setUp();
        connection.join('state');
        vi.advanceTimersByTime(0);
        last().onReady();
        last().onError();
        vi.advanceTimersByTime(1_000);
        last().onReady();
        last().onError();
        vi.advanceTimersByTime(1_999);
        expect(sources).toHaveLength(2);
        vi.advanceTimersByTime(1);
        expect(sources).toHaveLength(3);
        last().onReady();
        last().onPing();
        last().onError();
        vi.advanceTimersByTime(1_000);
        expect(sources).toHaveLength(4);
    });

    it('ignores what a dropped connection still has to say', () => {
        const { connection, connect, sources, notices } = setUp();
        connect();
        sources[0].onError();
        vi.advanceTimersByTime(1_000);
        notices.length = 0;
        sources[0].onReady();
        sources[0].onSignal({ type: 'inputs' });
        sources[0].onError();
        expect(notices).toEqual([]);
        expect(connection.isCalm()).toBe(false);
        expect(sources).toHaveLength(2);
    });

    it('does not go back to a room that was closed', () => {
        const { connection, connect, last, sources, notices } = setUp();
        connect();
        last().onSignal({ type: 'closed' });
        expect(notices).toEqual([{ type: 'closed' }]);
        vi.advanceTimersByTime(120_000);
        expect(sources).toHaveLength(1);
        expect(connection.status()).toBe('live');
    });
});

describe('waking up', () => {
    it('only reads again when the connection was heard a moment ago', () => {
        const { connection, connect, sources, notices } = setUp();
        connect();
        vi.advanceTimersByTime(10_000);
        connection.wake();
        expect(sources).toHaveLength(1);
        expect(notices).toEqual([{ type: 'refresh' }]);
    });

    it('reopens one that slept, once, however many events the browser fires', () => {
        const { connection, connect, sources, openOnes } = setUp();
        connect();
        // Asleep: the clock moves on and no timer runs.
        vi.setSystemTime(600_000);
        connection.wake();
        connection.wake();
        connection.wake();
        expect(sources).toHaveLength(2);
        expect(openOnes()).toBe(1);
    });

    it('does not wait for the next retry', () => {
        const { connection, connect, sources, last } = setUp();
        connect();
        last().onError();
        connection.wake();
        expect(sources).toHaveLength(2);
        vi.advanceTimersByTime(1_000);
        expect(sources).toHaveLength(2);
    });
});

describe('what the player is told', () => {
    it('says nothing of a cut that mends itself', () => {
        const { connect, last, statuses } = setUp();
        connect();
        last().onError();
        vi.advanceTimersByTime(1_000);
        last().onReady();
        vi.advanceTimersByTime(10_000);
        expect(statuses).toEqual([]);
    });

    it('goes from polling to offline when the requests fail too, and back to live', () => {
        const { connection, connect, last, statuses } = setUp();
        connect();
        last().onError();
        vi.advanceTimersByTime(4_000);
        connection.noteRequest(false);
        connection.noteRequest(false);
        connection.noteRequest(true);
        last().onReady();
        expect(statuses).toEqual(['polling', 'offline', 'polling', 'live']);
    });

    it('keeps polling, without retrying, where there is no EventSource', () => {
        const { connection, statuses } = setUp({ supported: false });
        connection.join('state');
        vi.advanceTimersByTime(60_000);
        expect(connection.isCalm()).toBe(false);
        expect(statuses).toEqual(['polling']);
        expect(vi.getTimerCount()).toBe(0);
    });
});
