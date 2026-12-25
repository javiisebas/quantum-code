import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emitRoomSignal, subscribeToRoom } from './signal-bus';
import { openSignalStream } from './signal-stream';
import type { SignalChannel } from './signals';

const NS = 'stream-test';
const CODE = 200001;
const PLACES = 40;

/** How many listeners the room has, found out by filling what is left. */
const listeners = (): number => {
    const mine: (() => void)[] = [];
    for (;;) {
        const leave = subscribeToRoom(NS, CODE, () => {});
        if (!leave) break;
        mine.push(leave);
    }
    mine.forEach((leave) => leave());
    return PLACES - mine.length;
};

const open = (channels: SignalChannel[] = ['state']) => {
    const abort = new AbortController();
    const stream = openSignalStream({ namespace: NS, code: CODE, channels, abort: abort.signal });
    if (!stream) throw new Error('the room was full');
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    /** The next message, or null when the stream has ended. */
    const next = async (): Promise<string | null> => {
        const { done, value } = await reader.read();
        return done ? null : decoder.decode(value);
    };
    return { abort, reader, next };
};

const endings: [string, (stream: ReturnType<typeof open>) => void][] = [
    ['the request is aborted', ({ abort }) => abort.abort()],
    ['the reader cancels', ({ reader }) => void reader.cancel()],
    ['its ten minutes are up', () => void vi.advanceTimersByTime(10 * 60_000)],
];

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
});

afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
});

describe('signal stream', () => {
    it('greets with the server time and then tells only what was asked for', async () => {
        const { next, abort } = open(['state']);
        emitRoomSignal(NS, CODE, { type: 'inputs' });
        emitRoomSignal(NS, CODE, { type: 'state', rev: 9 });
        expect(await next()).toBe('event: ready\ndata: {"now":1000}\n\n');
        expect(await next()).toBe('event: state\ndata: {"rev":9}\n\n');
        abort.abort();
    });

    it('pings every 15 s with an event the browser can hear', async () => {
        const { next, abort } = open();
        await next();
        vi.advanceTimersByTime(15_000);
        expect(await next()).toBe('event: ping\ndata: {"now":16000}\n\n');
        abort.abort();
    });

    it('says the room was closed, whatever was asked for, and ends', async () => {
        const { next } = open(['presence']);
        await next();
        emitRoomSignal(NS, CODE, { type: 'closed' });
        expect(await next()).toBe('event: closed\ndata: {}\n\n');
        expect(await next()).toBeNull();
        expect(listeners()).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it.each(endings)('leaves nothing behind when %s', (_, end) => {
        const stream = open();
        expect(listeners()).toBe(1);
        end(stream);
        expect(listeners()).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('leaves nothing behind when the request was already aborted', () => {
        openSignalStream({
            namespace: NS,
            code: CODE,
            channels: ['state'],
            abort: AbortSignal.abort(),
        });
        expect(listeners()).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('gives up on a reader that stopped reading', () => {
        open();
        for (let rev = 0; rev < 200; rev += 1) emitRoomSignal(NS, CODE, { type: 'state', rev });
        expect(listeners()).toBe(0);
    });

    it('returns null when the room is full, without starting any timer', () => {
        const leaves = Array.from({ length: PLACES }, () => subscribeToRoom(NS, CODE, () => {}));
        const stream = openSignalStream({
            namespace: NS,
            code: CODE,
            channels: ['state'],
            abort: new AbortController().signal,
        });
        expect(stream).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
        leaves.forEach((leave) => leave?.());
    });
});
