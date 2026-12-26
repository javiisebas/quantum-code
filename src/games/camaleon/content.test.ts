import { describe, expect, it } from 'vitest';
import { camaleonContent, parseTopicLine } from './content';
import { camaleonManifest } from './manifest';
import { BOARD_SIZE, fold, isTopic, MAX_WORD_LENGTH } from './topic';

const allTopics = Object.values(camaleonContent.packs).flat();
const letters = 'abcdefghijklmnop'.split('');

describe('camaleon packs', () => {
    it('match the manifest, one to one', () => {
        expect((camaleonManifest.packs ?? []).map((pack) => pack.id)).toEqual(
            Object.keys(camaleonContent.packs),
        );
    });

    it('are big enough to play on their own', () => {
        expect(allTopics.length).toBeGreaterThanOrEqual(90);
        for (const topics of Object.values(camaleonContent.packs)) {
            expect(topics.length).toBeGreaterThanOrEqual(camaleonContent.minItems);
        }
    });

    it('never repeat a theme', () => {
        const themes = allTopics.map(({ theme }) => fold(theme));
        expect(themes.filter((theme, i) => themes.indexOf(theme) !== i)).toEqual([]);
        expect(new Set(allTopics.map(camaleonContent.idOf)).size).toBe(allTopics.length);
    });

    it.each(allTopics)('«$theme» fills the board with different words', (topic) => {
        expect(topic.words).toHaveLength(BOARD_SIZE);
        expect(new Set(topic.words.map(fold)).size).toBe(BOARD_SIZE);
        expect(isTopic(topic)).toBe(true);
    });

    it('fit in a quarter of a phone: no long word that would have to be cut', () => {
        const long = allTopics
            .flatMap(({ words }) => words)
            .filter((word) => word.split(' ').some((part) => part.length > 11));
        expect(long).toEqual([]);
    });
});

describe('parseTopicLine', () => {
    it('reads a theme and its words', () => {
        expect(parseTopicLine(` Letras :${letters.join(' , ')},`)).toEqual({
            theme: 'Letras',
            words: letters,
        });
    });

    it.each([
        ['no theme', letters.join(', ')],
        ['an empty theme', `: ${letters.join(', ')}`],
        ['too few words', `Letras: ${letters.slice(1).join(', ')}`],
        ['too many words', `Letras: ${letters.join(', ')}, q`],
        ['a repeated word', `Letras: ${letters.slice(1).join(', ')}, B`],
        [
            'a word that is too long',
            `Letras: ${letters.slice(1).join(', ')}, ${'x'.repeat(MAX_WORD_LENGTH + 1)}`,
        ],
    ])('rejects a line with %s', (_, line) => {
        expect(parseTopicLine(line)).toBeNull();
    });
});
