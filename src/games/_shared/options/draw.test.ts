import { describe, expect, it } from 'vitest';
import { drawCards } from './draw';

const idOf = (card: string) => card;
const deckOf = (prefix: string, size: number) =>
    Array.from({ length: size }, (_, i) => `${prefix}${i}`);

describe('drawCards', () => {
    it('deals the whole deck before repeating a card, whatever the size of each draw', () => {
        const deck = deckOf('a', 20);
        for (let run = 0; run < 50; run++) {
            let used: string[] = [];
            const seen: string[] = [];
            for (const n of [1, 5, 3, 7, 4]) {
                const result = drawCards({ deck, idOf, used, n });
                expect(result.items).toHaveLength(n);
                used = result.used;
                seen.push(...result.items);
            }
            expect(new Set(seen).size).toBe(20);
        }
    });

    it('stays distinct inside a draw that crosses the end of the deck', () => {
        const deck = deckOf('a', 10);
        for (let run = 0; run < 200; run++) {
            const first = drawCards({ deck, idOf, used: [], n: 7 });
            const second = drawCards({ deck, idOf, used: first.used, n: 8 });
            expect(new Set(second.items).size).toBe(8);
            // The three cards that were left come out before any repeat.
            const left = deck.filter((card) => !first.items.includes(card));
            expect(second.items).toEqual(expect.arrayContaining(left));
        }
    });

    it('does not open a new lap with the card that closed the last one', () => {
        const deck = deckOf('a', 4);
        for (let run = 0; run < 200; run++) {
            let used: string[] = [];
            let last = '';
            for (let i = 0; i < 12; i++) {
                const result = drawCards({ deck, idOf, used, n: 1 });
                expect(result.items[0]).not.toBe(last);
                last = result.items[0];
                used = result.used;
            }
        }
    });

    it('remembers a pack that was switched off and on again', () => {
        const [a, b] = [deckOf('a', 6), deckOf('b', 3)];
        const first = drawCards({ deck: a, idOf, used: [], n: 4 });
        // Play pack B past its end, so its own lap restarts.
        let used = first.used;
        for (let i = 0; i < 5; i++) used = drawCards({ deck: b, idOf, used, n: 1 }).used;

        const back = drawCards({ deck: a, idOf, used, n: 2 });
        for (const card of back.items) expect(first.items).not.toContain(card);
    });

    it('returns the whole deck when asked for more, and nothing from an empty one', () => {
        const deck = ['a', 'b', 'b', 'c'];
        expect(drawCards({ deck, idOf, used: ['a'], n: 99 }).items.sort()).toEqual(['a', 'b', 'c']);
        expect(drawCards({ deck: [], idOf, used: ['a'], n: 3 })).toEqual({
            items: [],
            used: ['a'],
        });
    });

    it.each([0, -1, Number.NaN])('deals nothing for n = %s', (n) => {
        expect(drawCards({ deck: ['a'], idOf, used: [], n }).items).toEqual([]);
    });
});
