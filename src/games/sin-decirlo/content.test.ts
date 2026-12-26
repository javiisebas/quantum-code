import { describe, expect, it } from 'vitest';
import { MAX_FORBIDDEN, MAX_WORD_LENGTH, parseCard, sinDecirloContent } from './content';
import { sinDecirloManifest } from './manifest';

const cards = Object.values(sinDecirloContent.packs).flat();

describe('sin decirlo packs', () => {
    it('match the manifest, one to one', () => {
        expect((sinDecirloManifest.packs ?? []).map((pack) => pack.id)).toEqual(
            Object.keys(sinDecirloContent.packs),
        );
    });

    it('are big enough to play on their own', () => {
        expect(cards.length).toBeGreaterThanOrEqual(260);
        for (const pack of Object.values(sinDecirloContent.packs)) {
            expect(pack.length).toBeGreaterThanOrEqual(sinDecirloContent.minItems);
        }
    });

    it('never repeat a word across packs', () => {
        const ids = cards.map(sinDecirloContent.idOf);
        expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    });

    it('forbid five words on every card', () => {
        expect(cards.filter((card) => card.forbidden.length !== MAX_FORBIDDEN)).toEqual([]);
    });
});

describe('parseCard', () => {
    it('reads the word and its forbidden ones', () => {
        expect(parseCard(' Paella : arroz,Valencia , marisco,')).toEqual({
            word: 'Paella',
            forbidden: ['arroz', 'Valencia', 'marisco'],
        });
    });

    it.each([
        'Paella',
        'Paella:',
        ': arroz, Valencia',
        'Paella: arroz, Arroz',
        'Paella: paella, arroz',
        'Paella: a, b, c, d, e, f',
        `${'a'.repeat(MAX_WORD_LENGTH + 1)}: arroz`,
    ])('rejects %j', (line) => {
        expect(parseCard(line)).toBeNull();
    });
});
