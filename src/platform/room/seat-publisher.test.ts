import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeatPublisher } from './seat-publisher';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const setUp = () => {
    const sent: string[] = [];
    const world = { failing: false };
    const publisher = createSeatPublisher(async (job: { value: string }) => {
        if (world.failing) throw new Error('no network');
        sent.push(job.value);
    });
    const publish = (values: Record<number, string>) =>
        publisher.publish(
            new Map(Object.entries(values).map(([seat, value]) => [Number(seat), { value }])),
        );
    return { sent, world, publisher, publish };
};

describe('seat publisher', () => {
    it('sends every seat its own value', async () => {
        const { sent, publish } = setUp();
        publish({ 1: 'a', 2: 'b', 3: 'c' });
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toEqual(['a', 'b', 'c']);
    });

    it('sends again only the seat that changed', async () => {
        const { sent, publish } = setUp();
        publish({ 1: 'a', 2: 'b' });
        await vi.advanceTimersByTimeAsync(0);
        publish({ 1: 'a', 2: 'z' });
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toEqual(['a', 'b', 'z']);
    });

    it('loses no seat while the network is down, across a remount', async () => {
        const { sent, world, publisher, publish } = setUp();
        world.failing = true;
        publish({ 1: 'a', 2: 'b' });
        await vi.advanceTimersByTimeAsync(100);
        publisher.stop();
        publisher.start();
        publish({ 1: 'a2', 2: 'b' });
        world.failing = false;
        await vi.advanceTimersByTimeAsync(5_000);
        expect(sent.sort()).toEqual(['a2', 'b']);
    });
});
