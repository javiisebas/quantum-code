import { afterEach, describe, expect, it, vi } from 'vitest';

// CI injects placeholder Upstash creds; the stores must resolve their in-memory backend here.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.UPSTASH_REDIS_KV_REST_API_URL;
delete process.env.UPSTASH_REDIS_KV_REST_API_TOKEN;

import { putInput, putPrivate, readState, writeState } from './live-store';
import { heartbeat } from './presence-store';
import { deleteRoom, writeRoomIfAbsent } from './room-store';
import { emitRoomSignal, subscribeToRoom } from './signal-bus';
import type { RoomSignal } from './signals';

const NS = 'bus-test';
const leaves: (() => void)[] = [];

const listen = (code: number, listener: (signal: RoomSignal) => void) => {
    const leave = subscribeToRoom(NS, code, listener);
    if (leave) leaves.push(leave);
    return leave;
};

const heardIn = (code: number): RoomSignal[] => {
    const heard: RoomSignal[] = [];
    listen(code, (signal) => heard.push(signal));
    return heard;
};

afterEach(() => {
    leaves.splice(0).forEach((leave) => leave());
    vi.restoreAllMocks();
});

describe('signal bus', () => {
    it('reaches the listeners of that room and no other', () => {
        const here = heardIn(100001);
        const there = heardIn(100002);
        emitRoomSignal(NS, 100001, { type: 'inputs' });
        expect(here).toEqual([{ type: 'inputs' }]);
        expect(there).toEqual([]);
    });

    it('stops telling whoever left, however many times they leave', () => {
        const heard: RoomSignal[] = [];
        const leave = listen(100001, (signal) => heard.push(signal));
        const other = heardIn(100001);
        leave?.();
        leave?.();
        emitRoomSignal(NS, 100001, { type: 'presence' });
        expect(heard).toEqual([]);
        expect(other).toHaveLength(1);
    });

    it('takes 40 listeners per room and frees the place of each one that leaves', () => {
        const all = Array.from({ length: 40 }, () => listen(100003, () => {}));
        expect(all.every((leave) => leave !== null)).toBe(true);
        expect(listen(100003, () => {})).toBeNull();
        expect(listen(100004, () => {})).not.toBeNull();
        all[0]?.();
        expect(listen(100003, () => {})).not.toBeNull();
    });

    it('survives a listener that throws and one that leaves while being told', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        listen(100005, () => {
            throw new Error('dead socket');
        });
        const leave: (() => void) | null = listen(100005, () => leave?.());
        const last = heardIn(100005);
        emitRoomSignal(NS, 100005, { type: 'state', rev: 1 });
        expect(last).toEqual([{ type: 'state', rev: 1 }]);
    });
});

describe('the stores announce their writes', () => {
    it('after writing, with the rev and without the seat', async () => {
        const reads: Promise<unknown>[] = [];
        const heard: RoomSignal[] = [];
        listen(100010, (signal) => {
            heard.push(signal);
            if (signal.type === 'state') reads.push(readState(NS, 100010));
        });
        await writeState(NS, 100010, { rev: 7, state: { phase: 'guess' } });
        await putInput(NS, 100010, 1, 3, 'secreto');
        await putPrivate(NS, 100010, 1, 3, 'secreto');
        expect(heard).toEqual([{ type: 'state', rev: 7 }, { type: 'inputs' }, { type: 'private' }]);
        expect(await reads[0]).toEqual({ rev: 7, state: { phase: 'guess' } });
    });

    it('announces an arrival once, not every heartbeat', async () => {
        const heard = heardIn(100011);
        await heartbeat(NS, 100011, 'ana');
        await heartbeat(NS, 100011, 'ana');
        await heartbeat(NS, 100011, 'leo');
        expect(heard).toEqual([{ type: 'presence' }, { type: 'presence' }]);
    });

    it('announces that the room was closed', async () => {
        await writeRoomIfAbsent(NS, 100012, {});
        const heard = heardIn(100012);
        await deleteRoom(NS, 100012);
        expect(heard).toEqual([{ type: 'closed' }]);
    });
});
