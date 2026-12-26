import { describe, expect, it } from 'vitest';
import {
    MAX_PLACE_LENGTH,
    MAX_ROLE_LENGTH,
    parsePlace,
    QUESTIONS,
    spyfallContent,
} from './content';
import { spyfallManifest } from './manifest';

const { packs, idOf, minItems, custom } = spyfallContent;
const places = Object.values(packs).flat();

describe('spyfall content', () => {
    it('has a deck for every pack of the manifest, each enough to play with', () => {
        expect(Object.keys(packs)).toEqual((spyfallManifest.packs ?? []).map((pack) => pack.id));
        for (const pack of Object.values(packs)) {
            expect(pack.length).toBeGreaterThanOrEqual(minItems);
        }
        expect(places.length).toBeGreaterThanOrEqual(60);
    });

    it('never repeats a place or a question', () => {
        expect(new Set(places.map(idOf)).size).toBe(places.length);
        expect(new Set(QUESTIONS).size).toBe(QUESTIONS.length);
    });

    it.each(places)('$name has eight roles that fit on the card', ({ name, roles }) => {
        expect(name.length).toBeLessThanOrEqual(MAX_PLACE_LENGTH);
        expect(roles.length).toBeGreaterThanOrEqual(8);
        expect(new Set(roles).size).toBe(roles.length);
        for (const role of roles) expect(role.length).toBeLessThanOrEqual(MAX_ROLE_LENGTH);
    });
});

describe('parsePlace', () => {
    it('reads its own example', () => {
        expect(parsePlace(custom?.placeholder ?? '')).toEqual({
            name: 'Casa de la abuela',
            roles: ['abuela', 'nieto favorito', 'gato'],
        });
    });

    it('drops empty and repeated roles', () => {
        expect(parsePlace('Bar: Dueño, , dueño, Cliente, Perro,')?.roles).toEqual([
            'Dueño',
            'Cliente',
            'Perro',
        ]);
    });

    it.each([
        ['no colon', 'Bar, dueño, cliente, perro'],
        ['no name', ': dueño, cliente, perro'],
        ['too few roles', 'Bar: dueño, cliente'],
        ['a name that does not fit', `${'a'.repeat(MAX_PLACE_LENGTH + 1)}: uno, dos, tres`],
        ['a role that does not fit', `Bar: uno, dos, ${'a'.repeat(MAX_ROLE_LENGTH + 1)}`],
    ])('rejects a line with %s', (_, line) => {
        expect(parsePlace(line)).toBeNull();
    });
});
