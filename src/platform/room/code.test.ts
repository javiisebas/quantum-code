import { describe, expect, it } from 'vitest';
import { generateCode, parseCode } from './code';

describe('generateCode', () => {
    it('always returns an integer within [100000, 999999] (over 1000 runs)', () => {
        for (let run = 0; run < 1000; run++) {
            const code = generateCode();
            expect(Number.isInteger(code)).toBe(true);
            expect(code).toBeGreaterThanOrEqual(100000);
            expect(code).toBeLessThanOrEqual(999999);
        }
    });
});

describe('parseCode', () => {
    const cases: Array<{ input: string | null; expected: number | null }> = [
        { input: '123456', expected: 123456 },
        { input: '100000', expected: 100000 },
        { input: '999999', expected: 999999 },
        { input: '99999', expected: null }, // too short
        { input: '1000000', expected: null }, // too long / out of range
        { input: '000000', expected: null }, // below range
        { input: 'abc', expected: null },
        { input: '', expected: null },
        { input: null, expected: null },
        { input: '12345a', expected: null }, // trailing non-digit
        { input: ' 123456 ', expected: null }, // parseCode does not trim -> invalid
    ];

    it.each(cases)('parseCode($input) -> $expected', ({ input, expected }) => {
        expect(parseCode(input)).toBe(expected);
    });
});
