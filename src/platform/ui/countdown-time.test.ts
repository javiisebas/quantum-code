import { formatClock, msToNextSecond, secondsLeft, spokenTime } from '@/platform/ui/countdown-time';
import { describe, expect, it } from 'vitest';

describe('secondsLeft', () => {
    it('keeps the last second up until the time is over', () => {
        expect(secondsLeft(10_000, 0)).toBe(10);
        expect(secondsLeft(10_000, 1)).toBe(10);
        expect(secondsLeft(10_000, 9_999)).toBe(1);
        expect(secondsLeft(10_000, 10_000)).toBe(0);
    });

    it('stays at zero when the tab wakes up late', () => {
        expect(secondsLeft(10_000, 600_000)).toBe(0);
    });
});

describe('msToNextSecond', () => {
    it('lands exactly where the number changes', () => {
        for (const now of [0, 1, 500, 999, 1_000, 8_250, 9_999]) {
            const next = now + msToNextSecond(10_000, now);
            expect(secondsLeft(10_000, next)).toBe(secondsLeft(10_000, now) - 1);
            expect(secondsLeft(10_000, next - 1)).toBe(secondsLeft(10_000, now));
        }
    });

    it('has nothing to wait for once it is over', () => {
        expect(msToNextSecond(10_000, 12_000)).toBe(0);
    });
});

describe('formatClock', () => {
    it('only shows minutes when there are any', () => {
        expect(formatClock(0)).toBe('0');
        expect(formatClock(59)).toBe('59');
        expect(formatClock(60)).toBe('1:00');
        expect(formatClock(125)).toBe('2:05');
    });
});

describe('spokenTime', () => {
    it('agrees in number', () => {
        expect(spokenTime(1)).toBe('Queda 1 segundo');
        expect(spokenTime(10)).toBe('Quedan 10 segundos');
        expect(spokenTime(60)).toBe('Queda 1 minuto');
        expect(spokenTime(121)).toBe('Quedan 2 minutos y 1 segundo');
        expect(spokenTime(0)).toBe('Se acabó el tiempo');
    });
});
