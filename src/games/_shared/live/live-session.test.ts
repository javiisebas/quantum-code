import { describe, expect, it } from 'vitest';
import { readRemovedPlayers, splitRoster } from './live-session';

const ana = { seat: 1, name: 'Ana' };
const bea = { seat: 2, name: 'Bea' };
const leo = { seat: 3, name: 'Leo' };

describe('splitRoster', () => {
    it('counts everybody until somebody is taken out', () => {
        expect(splitRoster([ana, bea], [], null)).toEqual({ players: [ana, bea], removed: [] });
    });

    it('sets apart who was taken out and keeps the order of the rest', () => {
        expect(splitRoster([ana, bea, leo], [bea], null)).toEqual({
            players: [ana, leo],
            removed: [bea],
        });
    });

    it('tells apart two players with the same name', () => {
        const other = { seat: 4, name: 'Ana' };
        expect(splitRoster([ana, other], [other], null).players).toEqual([ana]);
    });

    it('lets back in whoever signs up again under another name', () => {
        const renamed = { seat: 2, name: 'Beatriz' };
        expect(splitRoster([ana, renamed], [bea], null)).toEqual({
            players: [ana, renamed],
            removed: [],
        });
    });

    it('never leaves out the seat of the host', () => {
        expect(splitRoster([ana, bea], [ana], ana.seat).players).toEqual([ana, bea]);
    });

    it('does not offer back somebody who is not in the room', () => {
        expect(splitRoster([ana], [bea], null).removed).toEqual([]);
    });
});

describe('readRemovedPlayers', () => {
    it('brings back the note of this room', () => {
        expect(readRemovedPlayers({ code: 123456, players: [bea] }, 123456)).toEqual([bea]);
    });

    it('ignores the note of another room', () => {
        expect(readRemovedPlayers({ code: 654321, players: [bea] }, 123456)).toEqual([]);
    });

    it('survives damaged storage', () => {
        for (const raw of [null, 'x', { code: 123456 }, { code: 123456, players: 'Bea' }]) {
            expect(readRemovedPlayers(raw, 123456)).toEqual([]);
        }
        expect(readRemovedPlayers({ code: 123456, players: [null, bea] }, 123456)).toEqual([bea]);
    });
});
