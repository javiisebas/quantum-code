import { describe, expect, it } from 'vitest';
import { tally } from './tally';

describe('tally', () => {
    it('has nobody ahead without votes', () => {
        expect(tally({})).toEqual({ counts: {}, leaders: [] });
    });

    it('names the most voted', () => {
        expect(tally({ 1: 3, 2: 3, 3: 1 })).toEqual({ counts: { 1: 1, 3: 2 }, leaders: [3] });
    });

    it('names everyone in a tie, in seat order', () => {
        expect(tally({ 1: 10, 10: 2, 2: 10, 3: 2 }).leaders).toEqual([2, 10]);
        expect(tally({ 1: 2, 2: 3, 3: 1 }).leaders).toEqual([1, 2, 3]);
    });
});
