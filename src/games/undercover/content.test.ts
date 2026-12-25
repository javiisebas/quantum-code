import { describe, expect, it } from 'vitest';
import { parsePairLine, undercoverContent } from './content';
import { MAX_WORD_LENGTH } from './domain';
import { undercoverManifest } from './manifest';

const allPairs = Object.values(undercoverContent.packs).flat();

describe('undercover packs', () => {
    it('match the manifest, one to one', () => {
        expect((undercoverManifest.packs ?? []).map((pack) => pack.id)).toEqual(
            Object.keys(undercoverContent.packs),
        );
    });

    it('are big enough to play on their own', () => {
        expect(allPairs.length).toBeGreaterThanOrEqual(150);
        for (const pairs of Object.values(undercoverContent.packs)) {
            expect(pairs.length).toBeGreaterThanOrEqual(undercoverContent.minItems);
        }
    });

    it('never repeat a pair, in either order, across packs', () => {
        const ids = allPairs.map(undercoverContent.idOf);
        expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    });

    it('only hold pairs a host could have written', () => {
        for (const [a, b] of allPairs) expect(parsePairLine(`${a} / ${b}`)).toEqual([a, b]);
    });
});

describe('parsePairLine', () => {
    it.each(['Croqueta / Empanadilla', 'Croqueta,Empanadilla', ' Croqueta ; Empanadilla '])(
        'reads %j',
        (line) => {
            expect(parsePairLine(line)).toEqual(['Croqueta', 'Empanadilla']);
        },
    );

    it.each(['Croqueta', 'Croqueta /', '/ Croqueta', 'a / b / c', 'Sol / sol'])(
        'rejects %j',
        (line) => {
            expect(parsePairLine(line)).toBeNull();
        },
    );

    it('shares the word limit with the room API', () => {
        const longest = 'a'.repeat(MAX_WORD_LENGTH);
        expect(parsePairLine(`${longest} / Sol`)).toEqual([longest, 'Sol']);
        expect(parsePairLine(`${longest}a / Sol`)).toBeNull();
    });
});
