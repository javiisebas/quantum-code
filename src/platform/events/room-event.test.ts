import { describe, expect, it } from 'vitest';
import { isEventMeta, isGameEventType } from './room-event';

describe('isGameEventType', () => {
    it('accepts only what a host may announce', () => {
        expect(isGameEventType('game.started')).toBe(true);
        expect(isGameEventType('game.ended')).toBe(true);
        expect(isGameEventType('room.closed')).toBe(false);
        expect(isGameEventType('room.created')).toBe(false);
        expect(isGameEventType(undefined)).toBe(false);
    });
});

describe('isEventMeta', () => {
    it('accepts a flat record of numbers', () => {
        expect(isEventMeta({})).toBe(true);
        expect(isEventMeta({ players: 5, rounds: 0, best_score: 1.5 })).toBe(true);
    });

    it.each([
        ['text, which could be a name', { winner: 'Lola' }],
        ['a number nobody can serialise', { players: Infinity }],
        ['nested data', { players: { total: 3 } }],
        ['an array', [1, 2]],
        ['null', null],
        ['a key that is not a short identifier', { 'Lola García': 1 }],
        ['a key that is too long', { ['a'.repeat(25)]: 1 }],
        ['too many keys', Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${i}`, i]))],
    ])('rejects %s', (_, meta) => {
        expect(isEventMeta(meta)).toBe(false);
    });
});
