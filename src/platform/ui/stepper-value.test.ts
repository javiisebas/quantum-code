import { stepValue } from '@/platform/ui/stepper-value';
import { describe, expect, it } from 'vitest';

describe('stepValue', () => {
    const range = { min: 30, max: 100, step: 15 };

    it('moves one step', () => {
        expect(stepValue(45, 1, range)).toBe(60);
        expect(stepValue(45, -1, range)).toBe(30);
    });

    it('never leaves the range', () => {
        expect(stepValue(90, 1, range)).toBe(100);
        expect(stepValue(30, -1, range)).toBe(30);
        expect(stepValue(500, 1, range)).toBe(100);
    });

    it('comes back to the grid from a value off it', () => {
        expect(stepValue(100, -1, range)).toBe(90);
        expect(stepValue(50, 1, range)).toBe(60);
        expect(stepValue(50, -1, range)).toBe(45);
    });

    it('does not collect floating point dust', () => {
        const tenths = { min: 0, max: 1, step: 0.1 };
        expect(stepValue(0.2, 1, tenths)).toBe(0.3);
        expect(stepValue(0.3, -1, tenths)).toBe(0.2);
    });
});
