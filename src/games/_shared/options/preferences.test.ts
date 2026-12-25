import type { GameContent } from '@/games/types';
import { describe, expect, it } from 'vitest';
import {
    createSettingsReader,
    parseCustomCards,
    parsePreferences,
    resolveDeck,
    summarizeOptions,
    type OptionsManifest,
} from './preferences';

const manifest: OptionsManifest = {
    settings: [
        {
            id: 'mode',
            label: 'Modo',
            kind: 'choice',
            options: [
                { value: 'calm', label: 'Tranquilo' },
                { value: 'fast', label: 'Rápido' },
            ],
            default: 'calm',
        },
        { id: 'extra', label: 'Extra', kind: 'toggle', default: true },
        {
            id: 'time',
            label: 'Tiempo',
            kind: 'number',
            min: 30,
            max: 90,
            step: 15,
            unit: 's',
            default: 60,
        },
    ],
    packs: [
        { id: 'one', label: 'Uno' },
        { id: 'two', label: 'Dos' },
        { id: 'three', label: 'Tres' },
    ],
};

const content: GameContent<string> = {
    packs: { one: ['a', 'b', 'c'], two: ['c', 'd'], three: ['e'] },
    idOf: (word) => word.toLowerCase(),
    minItems: 3,
    custom: {
        placeholder: '',
        help: '',
        maxItems: 4,
        parseLine: (line) => (line.length <= 5 ? line : null),
    },
};

const defaults = {
    settings: { mode: 'calm', extra: true, time: 60 },
    packs: ['one'],
    customText: '',
};

describe('parsePreferences', () => {
    it.each([null, undefined, 'x', 7, [], {}, { settings: [], packs: 'one', customText: 3 }])(
        'falls back to the defaults for %j',
        (raw) => {
            expect(parsePreferences(manifest, raw)).toEqual(defaults);
        },
    );

    it('keeps what is valid and resets, one by one, what is not', () => {
        const stored = {
            settings: { mode: 'gone', extra: false, time: 45, removed: 1 },
            packs: ['three', 'gone', 'two', 'two'],
            customText: 'hola',
        };
        expect(parsePreferences(manifest, stored)).toEqual({
            settings: { mode: 'calm', extra: false, time: 45 },
            packs: ['two', 'three'],
            customText: 'hola',
        });
    });

    it.each([29, 91, 50, Number.NaN, '45', null])('rejects %s as a stored number', (time) => {
        expect(parsePreferences(manifest, { settings: { time } }).settings.time).toBe(60);
    });

    it('tells an empty choice of packs from one that no longer exists', () => {
        expect(parsePreferences(manifest, { packs: [] }).packs).toEqual([]);
        expect(parsePreferences(manifest, { packs: ['gone'] }).packs).toEqual(['one']);
    });

    it('accepts a game with nothing to choose', () => {
        expect(parsePreferences({}, null)).toEqual({ settings: {}, packs: [], customText: '' });
    });
});

describe('parseCustomCards', () => {
    it('sorts lines into valid, rejected, repeated and beyond the maximum', () => {
        const cards = parseCustomCards(content, ' uno \r\n\ndos\nUNO\ndemasiado\ntres\nseis\nocho');
        expect(cards).toEqual({
            items: ['uno', 'dos', 'tres', 'seis'],
            rejected: ['demasiado'],
            repeated: 1,
            overflow: 1,
        });
    });

    it('ignores the text of a game that takes no custom cards', () => {
        const cards = parseCustomCards({ ...content, custom: undefined }, 'uno');
        expect(cards.items).toEqual([]);
        expect(cards.rejected).toEqual([]);
    });
});

describe('resolveDeck', () => {
    it('merges the chosen packs and the custom cards without duplicates', () => {
        const deck = resolveDeck(manifest, content, {
            ...defaults,
            packs: ['one', 'two'],
            customText: 'A\nz',
        });
        expect(deck.items).toEqual(['a', 'b', 'c', 'd', 'z']);
        expect(deck.fallback).toBe(false);
    });

    it('keeps the first pack on while the choice does not reach the minimum', () => {
        const deck = resolveDeck(manifest, content, { ...defaults, packs: ['three'] });
        expect(deck.fallback).toBe(true);
        expect(deck.activePacks).toEqual(['one', 'three']);
        expect(deck.items).toEqual(['a', 'b', 'c', 'e']);
    });

    it('lets custom cards stand alone once there are enough', () => {
        const deck = resolveDeck(manifest, content, {
            ...defaults,
            packs: [],
            customText: 'x\ny\nz',
        });
        expect(deck).toMatchObject({
            items: ['x', 'y', 'z'],
            activePacks: [],
            fallback: false,
        });
    });

    it('uses every pack when the manifest offers no choice', () => {
        const deck = resolveDeck({}, content, { ...defaults, packs: [] });
        expect(deck.items).toEqual(['a', 'b', 'c', 'd', 'e']);
    });
});

describe('createSettingsReader', () => {
    it('reads each kind and throws on a setting the manifest does not declare', () => {
        const settings = createSettingsReader(defaults.settings);
        expect(settings.choice('mode')).toBe('calm');
        expect(settings.flag('extra')).toBe(true);
        expect(settings.number('time')).toBe(60);
        expect(() => settings.number('mode')).toThrow(/mode/);
        expect(() => settings.flag('toString')).toThrow(/toString/);
    });
});

describe('summarizeOptions', () => {
    const summarize = (patch: Partial<typeof defaults>) => {
        const preferences = parsePreferences(manifest, { ...defaults, ...patch });
        return summarizeOptions(manifest, preferences, resolveDeck(manifest, content, preferences));
    };

    it('names only the packs when nothing else was changed', () => {
        expect(summarize({})).toBe('Uno');
        expect(summarize({ packs: ['one', 'two'] })).toBe('Uno y Dos');
        expect(summarize({ packs: ['one', 'two', 'three'] })).toBe('Uno y 2 packs más');
    });

    it('adds custom cards and changed settings', () => {
        expect(
            summarize({
                settings: { mode: 'fast', extra: false, time: 90 },
                customText: 'x',
            }),
        ).toBe('Uno · Lo vuestro: 1 · Modo: Rápido · Extra: no · Tiempo: 90 s');
    });
});
