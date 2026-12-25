import { describe, expect, it } from 'vitest';
import { createClock } from './clock';

/** A device whose clock runs `behind` ms late, in a world where the server's time is `at`. */
const device = (behind: number) => {
    let at = 1_000_000;
    const clock = createClock(() => at - behind);
    return {
        clock,
        error: () => clock.now() - at,
        pass: (ms: number) => {
            at += ms;
        },
        /** A request that takes `out` ms to get there and `back` ms to return. */
        request: (out: number, back: number) => {
            const sentAt = at - behind;
            at += out;
            const serverTime = at;
            at += back;
            clock.observe(serverTime, sentAt);
        },
        /** A message sent by the server that takes `delay` ms to arrive. */
        message: (delay: number) => {
            const serverTime = at;
            at += delay;
            clock.observeOneWay(serverTime);
        },
    };
};

describe('server clock', () => {
    it('is the local clock until something is known', () => {
        expect(createClock(() => 500).now()).toBe(500);
    });

    it('corrects a device that is minutes off', () => {
        const phone = device(180_000);
        phone.request(20, 20);
        expect(phone.error()).toBe(0);
    });

    it('keeps the sample with the shortest round trip', () => {
        const phone = device(-5_000);
        phone.request(10, 30);
        expect(phone.error()).toBe(-10);
        phone.request(50, 900);
        expect(phone.error()).toBe(-10);
        phone.request(5, 5);
        expect(phone.error()).toBe(0);
    });

    it('lets an old sample go, so a clock changed by hand is noticed', () => {
        const phone = device(0);
        phone.request(1, 1);
        phone.pass(6 * 60_000);
        phone.request(100, 200);
        expect(phone.error()).toBe(-50);
    });

    it('uses a message without an answer only when it proves the clock is late', () => {
        const phone = device(60_000);
        phone.message(80);
        expect(phone.error()).toBe(-80);
        phone.request(10, 10);
        phone.message(3_000);
        expect(phone.error()).toBe(0);
    });

    it('ignores what is not a time', () => {
        const clock = createClock(() => 500);
        clock.observe(NaN, 400);
        clock.observeOneWay(NaN);
        clock.observe(9_999, 600);
        expect(clock.now()).toBe(500);
    });
});
