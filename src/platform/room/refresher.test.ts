import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRefresher } from './refresher';

/** A read that takes `tookMs` and records when each one started. */
const setUp = ({ tookMs = 0, calm = false }: { tookMs?: number; calm?: boolean } = {}) => {
    const starts: number[] = [];
    const world = { calm, failing: false, inFlight: 0, mostAtOnce: 0, hangs: false };
    const read = (signal: AbortSignal) =>
        new Promise<void>((resolve, reject) => {
            starts.push(Date.now());
            world.inFlight += 1;
            world.mostAtOnce = Math.max(world.mostAtOnce, world.inFlight);
            const end = (finish: () => void) => {
                world.inFlight -= 1;
                finish();
            };
            const timer = world.hangs
                ? undefined
                : setTimeout(
                      () => end(world.failing ? () => reject(new Error('no network')) : resolve),
                      tookMs,
                  );
            signal.addEventListener('abort', () => {
                clearTimeout(timer);
                end(() => reject(new Error('aborted')));
            });
        });
    const refresher = createRefresher({ read, intervalMs: 1_000, isCalm: () => world.calm });
    return { starts, world, refresher };
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
});
afterEach(() => vi.useRealTimers());

describe('refresher', () => {
    it('polls at its own pace while nobody announces the changes', async () => {
        const { starts, refresher } = setUp({ tookMs: 100 });
        refresher.request();
        await vi.advanceTimersByTimeAsync(3_050);
        expect(starts).toEqual([0, 1_000, 2_000, 3_000]);
        refresher.stop();
    });

    it('slows down to 5 s when they are announced', async () => {
        const { starts, refresher } = setUp({ calm: true });
        refresher.request();
        await vi.advanceTimersByTimeAsync(10_050);
        expect(starts).toEqual([0, 5_000, 10_000]);
        refresher.stop();
    });

    it('tries a failed read again soon, however calm', async () => {
        const { starts, world, refresher } = setUp({ calm: true });
        world.failing = true;
        refresher.request();
        await vi.advanceTimersByTimeAsync(500);
        world.failing = false;
        await vi.advanceTimersByTimeAsync(2_000);
        expect(starts).toEqual([0, 1_000]);
        refresher.stop();
    });

    it('turns a burst into one read now and one after, never two at once', async () => {
        const { starts, world, refresher } = setUp({ tookMs: 100, calm: true });
        refresher.request();
        await vi.advanceTimersByTimeAsync(1_000);
        for (let i = 0; i < 20; i += 1) {
            refresher.request();
            await vi.advanceTimersByTimeAsync(5);
        }
        await vi.advanceTimersByTimeAsync(1_000);
        expect(starts).toEqual([0, 1_000, 1_300]);
        expect(world.mostAtOnce).toBe(1);
        refresher.stop();
    });

    it('gives up on a read that never answers', async () => {
        const { starts, world, refresher } = setUp();
        world.hangs = true;
        refresher.request();
        await vi.advanceTimersByTimeAsync(100);
        world.hangs = false;
        refresher.request();
        await vi.advanceTimersByTimeAsync(8_000);
        expect(starts).toHaveLength(2);
        expect(starts[1]).toBeGreaterThanOrEqual(8_000);
        refresher.stop();
    });

    it('stops for good, in the middle of a read too', async () => {
        const { starts, world, refresher } = setUp({ tookMs: 100 });
        refresher.request();
        await vi.advanceTimersByTimeAsync(50);
        refresher.stop();
        refresher.request();
        await vi.advanceTimersByTimeAsync(10_000);
        expect(starts).toEqual([0]);
        expect(world.inFlight).toBe(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('reads nothing when it is stopped before starting, as StrictMode does', async () => {
        const { starts, refresher } = setUp();
        refresher.request();
        refresher.stop();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(starts).toEqual([]);
    });
});
