import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLatestSender } from './latest-sender';
import { RoomAuthError } from './live-client';

describe('createLatestSender', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('sends one at a time and skips what was already replaced', async () => {
        const sent: number[] = [];
        let release: () => void = () => {};
        const sender = createLatestSender<number>((value) => {
            sent.push(value);
            return new Promise((resolve) => (release = resolve));
        });

        sender.push(1);
        sender.push(2);
        sender.push(3);
        expect(sent).toEqual([1]);

        release();
        await vi.runAllTimersAsync();
        expect(sent).toEqual([1, 3]);
    });

    it('retries a dropped value until it lands, and says when it is failing', async () => {
        const status: boolean[] = [];
        let failures = 3;
        const landed: string[] = [];
        const sender = createLatestSender<string>(
            async (value) => {
                if (failures-- > 0) throw new Error('offline');
                landed.push(value);
            },
            { onFailing: (failing) => status.push(failing) },
        );

        sender.push('clue');
        await vi.runAllTimersAsync();
        expect(landed).toEqual(['clue']);
        expect(status).toEqual([true, false]);
    });

    it('prefers a newer value over the one it was retrying', async () => {
        let offline = true;
        const landed: string[] = [];
        const sender = createLatestSender<string>(async (value) => {
            if (offline) throw new Error('offline');
            landed.push(value);
        });

        sender.push('old');
        await vi.advanceTimersByTimeAsync(0);
        sender.push('new');
        offline = false;
        await vi.runAllTimersAsync();
        expect(landed).toEqual(['new']);
    });

    it('gives up on a value the server rejects, but still takes the next one', async () => {
        const send = vi.fn(async (value: string) => {
            if (value === 'bad') throw new RoomAuthError();
        });
        const sender = createLatestSender<string>(send);

        sender.push('bad');
        await vi.runAllTimersAsync();
        expect(send).toHaveBeenCalledTimes(1);

        sender.push('good');
        await vi.runAllTimersAsync();
        expect(send).toHaveBeenCalledTimes(2);
    });

    it('drops what was still on its way once cleared', async () => {
        let offline = true;
        const landed: string[] = [];
        const sender = createLatestSender<string>(async (value) => {
            if (offline) throw new Error('offline');
            landed.push(value);
        });

        sender.push('lobby');
        await vi.advanceTimersByTimeAsync(0);
        sender.clear();
        offline = false;
        await vi.runAllTimersAsync();
        expect(landed).toEqual([]);
    });

    it('stops retrying when stopped and picks up where it was when started again', async () => {
        let offline = true;
        const landed: string[] = [];
        const sender = createLatestSender<string>(async (value) => {
            if (offline) throw new Error('offline');
            landed.push(value);
        });

        sender.push('state');
        await vi.advanceTimersByTimeAsync(0);
        sender.stop();
        await vi.runAllTimersAsync();
        offline = false;
        expect(landed).toEqual([]);

        sender.start();
        await vi.runAllTimersAsync();
        expect(landed).toEqual(['state']);
    });
});
