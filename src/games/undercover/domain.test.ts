import { describe, expect, it } from 'vitest';
import {
    buildUndercover,
    MAX_WORD_LENGTH,
    planInfiltrators,
    projectUndercover,
    type WordPair,
} from './domain';
import { undercoverManifest, validateUndercoverPayload } from './manifest';

const pair: WordPair = ['Gato', 'Tigre'];
const tables = Array.from(
    { length: undercoverManifest.maxPlayers - undercoverManifest.minPlayers + 1 },
    (_, i) => undercoverManifest.minPlayers + i,
);

describe('planInfiltrators', () => {
    it.each([
        [3, 1],
        [6, 1],
        [7, 2],
        [12, 2],
    ])('picks the automatic number for %i players', (count, impostors) => {
        expect(planInfiltrators({ count })).toEqual({ impostors, mrWhite: false });
    });

    it('keeps the civilians in the majority whatever the host asks for', () => {
        for (const count of tables) {
            for (const impostors of ['auto', 1, 2, 3] as const) {
                for (const mrWhite of [false, true]) {
                    const plan = planInfiltrators({ count, impostors, mrWhite });
                    const infiltrators = plan.impostors + (plan.mrWhite ? 1 : 0);
                    expect(plan.impostors).toBeGreaterThanOrEqual(1);
                    expect(count - infiltrators).toBeGreaterThan(infiltrators);
                }
            }
        }
    });

    it('honours the number asked for when the table allows it', () => {
        expect(planInfiltrators({ count: 7, impostors: 3 }).impostors).toBe(3);
        expect(planInfiltrators({ count: 5, impostors: 3 }).impostors).toBe(2);
        expect(planInfiltrators({ count: 12, impostors: 1 }).impostors).toBe(1);
    });

    it('only seats a Mr. White from five players up', () => {
        expect(planInfiltrators({ count: 4, mrWhite: true }).mrWhite).toBe(false);
        expect(planInfiltrators({ count: 5, mrWhite: true }).mrWhite).toBe(true);
    });
});

describe('buildUndercover', () => {
    for (const count of tables) {
        for (const mrWhite of [false, true]) {
            it(`deals a valid room for ${count} players (Mr. White: ${mrWhite})`, () => {
                for (let run = 0; run < 100; run++) {
                    const room = buildUndercover({ count, pair, mrWhite });
                    expect(validateUndercoverPayload(room)).toBe(true);
                    expect(room.wordBySeat).toHaveLength(count);

                    const plan = planInfiltrators({ count, mrWhite });
                    expect(new Set(room.undercoverSeats).size).toBe(plan.impostors);
                    expect(room.undercoverSeats).toEqual(
                        [...room.undercoverSeats].sort((a, b) => a - b),
                    );
                    expect(room.mrWhiteSeat !== undefined).toBe(plan.mrWhite);

                    const civilians = room.wordBySeat.filter(
                        (_, i) =>
                            !room.undercoverSeats.includes(i + 1) && i + 1 !== room.mrWhiteSeat,
                    );
                    const impostors = room.undercoverSeats.map((s) => room.wordBySeat[s - 1]);
                    expect(new Set(civilians).size).toBe(1);
                    expect(new Set(impostors).size).toBe(1);
                    expect([civilians[0], impostors[0]].sort()).toEqual([...pair].sort());
                }
            });
        }
    }

    it('gives the civilians either side of the pair, and moves the impostor around', () => {
        const civilianWords = new Set<string>();
        const impostorSeats = new Set<number>();
        for (let run = 0; run < 300; run++) {
            const { wordBySeat, undercoverSeats } = buildUndercover({ count: 4, pair });
            impostorSeats.add(undercoverSeats[0]);
            for (const [i, word] of wordBySeat.entries()) {
                if (!undercoverSeats.includes(i + 1)) civilianWords.add(word);
            }
        }
        expect(civilianWords.size).toBe(2);
        expect(impostorSeats.size).toBe(4);
    });
});

describe('seat projection (sealing)', () => {
    for (const count of tables) {
        it(`never tells a phone who the impostors are for ${count} players`, () => {
            for (let run = 0; run < 100; run++) {
                const room = buildUndercover({ count, pair, mrWhite: true });
                for (let seat = 1; seat <= count; seat++) {
                    // Whole-object equality: an impostor's view has the same shape as a
                    // civilian's, and neither carries anything else.
                    expect(projectUndercover(room, seat)).toEqual(
                        seat === room.mrWhiteSeat
                            ? { kind: 'mr-white', seat }
                            : { kind: 'word', seat, word: room.wordBySeat[seat - 1] },
                    );
                }
                expect(projectUndercover(room, count + 1)).toEqual({
                    kind: 'full',
                    seat: count + 1,
                });
            }
        });
    }
});

describe('validateUndercoverPayload', () => {
    const valid = { wordBySeat: ['Gato', 'Gato', 'Tigre'], undercoverSeats: [3] };
    const withMrWhite = { wordBySeat: ['Gato', '', 'Tigre'], undercoverSeats: [3], mrWhiteSeat: 2 };

    it('accepts a round with and without a Mr. White', () => {
        expect(validateUndercoverPayload(valid)).toBe(true);
        expect(validateUndercoverPayload(withMrWhite)).toBe(true);
    });

    it.each([
        ['nothing', null],
        ['no seats', { ...valid, wordBySeat: [] }],
        ['too many seats', { ...valid, wordBySeat: Array.from({ length: 21 }, () => 'Gato') }],
        ['a blank word', { ...valid, wordBySeat: ['Gato', '', 'Tigre'] }],
        ['a word that is not text', { ...valid, wordBySeat: ['Gato', 4, 'Tigre'] }],
        [
            'a word over the limit',
            { ...valid, wordBySeat: ['a'.repeat(MAX_WORD_LENGTH + 1), 'Gato', 'Tigre'] },
        ],
        ['no impostors', { ...valid, undercoverSeats: [] }],
        ['an impostor outside the table', { ...valid, undercoverSeats: [4] }],
        ['a Mr. White outside the table', { ...valid, mrWhiteSeat: 4 }],
        ['a Mr. White with a word', { ...valid, mrWhiteSeat: 1 }],
        ['a Mr. White who is also an impostor', { ...withMrWhite, undercoverSeats: [2] }],
        ['a null Mr. White', { ...valid, mrWhiteSeat: null }],
    ])('rejects %s', (_, payload) => {
        expect(validateUndercoverPayload(payload)).toBe(false);
    });
});
