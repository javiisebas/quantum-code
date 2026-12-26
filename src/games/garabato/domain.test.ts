import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { garabatoContent, parsePhrase } from './content';
import {
    Action,
    allReady,
    answerersOf,
    awayOf,
    createGame,
    dealHands,
    DrawInput,
    followingOf,
    Game,
    HURRY_MS,
    leadersOf,
    MAX_TITLE_LENGTH,
    mixOptions,
    Move,
    nonceOf,
    Option,
    rankOf,
    readDrawing,
    readTitle,
    readVote,
    readWant,
    reducer,
    reviveGame,
    rulesFrom,
    sameTitle,
    scoreVotes,
    shuffle,
    sketchOf,
    standings,
    tidyTitle,
} from './domain';
import { garabatoManifest } from './manifest';
import { encodeSketch } from './sketch';

const PLAYERS: LivePlayer[] = [
    { seat: 1, name: 'Ana' },
    { seat: 2, name: 'Bea' },
    { seat: 4, name: 'Leo' },
];
const CARDS = ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
const STROKES = encodeSketch([{ color: 1, size: 1, points: [{ x: 10, y: 20 }] }]);
const NOW = 1_000_000;

const newGame = (totalRounds = 1): Game =>
    createGame({
        players: PLAYERS,
        rules: { drawSeconds: 90, totalRounds },
        hands: dealHands(PLAYERS, CARDS),
        seed: 'seed',
        now: NOW,
    });
const play = (game: Game, move: Move, now = NOW): Game =>
    reducer(game, { ...move, step: game.step, now });
const drawing = (card: 0 | 1 = 0, strokes = STROKES): DrawInput => ({
    nonce: 'any',
    card,
    strokes,
    done: true,
});
const allDraw = (game: Game): Game =>
    play(game, { type: 'closeDraw', drawings: { 1: drawing(), 2: drawing(1), 4: drawing() } });

const option = (id: number, authors: number[], real = false): Option => ({
    id,
    text: `t${id}`,
    authors,
    real,
});

describe('rules', () => {
    it('gives small tables two rounds unless told otherwise', () => {
        const rules = (rounds: string, count: number) =>
            rulesFrom({ choice: (id) => (id === 'rounds' ? rounds : '60') }, count);
        expect(rules('auto', 4)).toEqual({ drawSeconds: 60, totalRounds: 2 });
        expect(rules('auto', 5).totalRounds).toBe(1);
        expect(rules('3', 10).totalRounds).toBe(3);
    });

    it('deals two phrases to each, none of them twice', () => {
        const hands = Object.values(dealHands(PLAYERS, CARDS)).flat();
        expect([...hands].sort()).toEqual([...CARDS].sort());
    });
});

describe('a whole game', () => {
    it('goes through every drawing and every round', () => {
        let game = allDraw(newGame(2));
        const shown: number[] = [];
        for (let round = 1; round <= 2; round++) {
            for (let i = 0; i < 3; i++) {
                expect(game.phase).toBe('title');
                const sketch = sketchOf(game);
                if (!sketch) throw new Error('No drawing on show');
                shown.push(sketch.artist);
                expect(answerersOf(game).map(({ seat }) => seat)).not.toContain(sketch.artist);
                game = play(game, { type: 'closeTitle', options: mixOptions(sketch, {}) });
                game = play(game, { type: 'closeVote', votes: {}, likes: {} });
                expect(game.phase).toBe('reveal');
                const hands = followingOf(game) === 'round' ? dealHands(PLAYERS, CARDS) : null;
                game = play(game, { type: 'next', hands });
            }
            if (round === 1) {
                expect(game.phase).toBe('draw');
                expect(game.round).toBe(2);
                game = allDraw(game);
            }
        }
        expect(game.phase).toBe('final');
        // The second round opens with somebody else.
        expect(shown).toEqual([1, 2, 4, 2, 4, 1]);
        expect(new Set(game.sketches.map(({ id }) => id)).size).toBe(6);
    });

    it('keeps the phrase chosen, and the other one as a decoy', () => {
        const [, second] = allDraw(newGame()).sketches;
        expect(second).toMatchObject({ artist: 2, title: 'cinco', decoy: 'dos' });
    });

    it('skips whoever left the sheet blank', () => {
        const game = play(newGame(), {
            type: 'closeDraw',
            drawings: { 1: drawing(0, ''), 4: drawing() },
        });
        expect(game.sketches.map(({ artist }) => artist)).toEqual([4]);
        expect(game.missed).toEqual({ 1: 0, 2: 1, 4: 0 });
    });

    it('goes on when nobody draws', () => {
        const blank = play(newGame(2), { type: 'closeDraw', drawings: {} });
        expect(blank.phase).toBe('blank');
        const again = play(blank, { type: 'next', hands: dealHands(PLAYERS, CARDS) });
        expect(again).toMatchObject({ phase: 'draw', round: 2 });
        const over = play(play(again, { type: 'closeDraw', drawings: {} }), {
            type: 'next',
            hands: null,
        });
        expect(over.phase).toBe('final');
    });

    it('ignores a decision taken in another phase', () => {
        const game = allDraw(newGame());
        const late: Action = { type: 'closeVote', votes: {}, likes: {}, step: 0, now: NOW };
        expect(reducer(game, late)).toBe(game);
        expect(play(game, { type: 'closeDraw', drawings: {} })).toBe(game);
    });

    it('never repeats a step, not even in a rematch', () => {
        let game = play(newGame(), { type: 'closeDraw', drawings: {} });
        game = play(game, { type: 'next', hands: null });
        const rematch = play(game, {
            type: 'restart',
            hands: dealHands(PLAYERS, CARDS),
            seed: 'other',
        });
        expect(rematch).toMatchObject({ phase: 'draw', round: 1, scores: {}, sketches: [] });
        expect(rematch.step).toBeGreaterThan(game.step);
        expect(nonceOf(rematch)).not.toBe(nonceOf(newGame()));
    });

    it('hurries without ever giving more time', () => {
        const game = newGame();
        expect(play(game, { type: 'hurry' }).endsAt).toBe(NOW + HURRY_MS);
        const last = play(game, { type: 'hurry' }, NOW + 88_000);
        expect(last.endsAt).toBe(NOW + 90_000);
    });
});

describe('waiting', () => {
    it('stops waiting for whoever misses two phases, and waits again if they come back', () => {
        let game = play(newGame(), {
            type: 'closeDraw',
            drawings: { 1: drawing(), 2: drawing() },
        });
        expect(allReady(game, [2])).toBe(false);
        game = play(game, { type: 'closeTitle', options: [option(0, [2]), option(1, [], true)] });
        expect(awayOf(game)).toEqual([4]);
        expect(allReady(game, [2])).toBe(true);
        game = play(game, { type: 'closeVote', votes: { 4: 1 }, likes: {} });
        expect(awayOf(game)).toEqual([]);
    });

    it('leaves it to the clock when there is nobody to wait for', () => {
        const game: Game = { ...newGame(), missed: { 1: 2, 2: 2, 4: 3 } };
        expect(allReady(game, [])).toBe(false);
    });
});

describe('scoreVotes', () => {
    const options = [option(0, [2]), option(1, [], true), option(2, [3, 4]), option(3, [])];

    it('pays the finder, the artist and whoever fooled somebody', () => {
        expect(scoreVotes(options, 1, { 2: 1, 3: 0, 4: 1 }, {})).toEqual({ 1: 4, 2: 5, 4: 3 });
    });

    it('pays everyone who wrote the same title', () => {
        expect(scoreVotes(options, 1, { 2: 2 }, {})).toEqual({ 3: 2, 4: 2 });
    });

    it('pays hearts to authors only', () => {
        expect(scoreVotes(options, 1, {}, { 1: 0, 2: 1, 3: 0, 4: 3 })).toEqual({ 2: 2 });
    });

    it('gives nothing to anybody who believes a decoy', () => {
        expect(scoreVotes(options, 1, { 2: 3 }, {})).toEqual({});
    });

    it('remembers the best-loved title', () => {
        const titled = play(allDraw(newGame()), {
            type: 'closeTitle',
            options: [option(0, [2]), option(1, [], true), option(2, [4])],
        });
        const { favourite } = play(titled, {
            type: 'closeVote',
            votes: {},
            likes: { 1: 2, 2: 2, 4: 1 },
        });
        expect(favourite).toEqual({ title: 't2', authors: [4], likes: 2 });
    });
});

describe('titles', () => {
    it('makes them all look the same', () => {
        expect(tidyTitle('  «un pulpo   en apuros.» ')).toBe('Un pulpo en apuros');
        expect(tidyTitle('UN PULPO')).toBe('Un pulpo');
        expect(tidyTitle('¿y mi gato?')).toBe('¿y mi gato?');
        expect(tidyTitle('a'.repeat(200))).toHaveLength(MAX_TITLE_LENGTH);
        expect(tidyTitle(tidyTitle('"Hola."'))).toBe(tidyTitle('"Hola."'));
    });

    it('knows the real one under a disguise', () => {
        expect(sameTitle('Un camión con HIPO', 'camion, con hipo!')).toBe(true);
        expect(sameTitle('un volcán con hipo', 'un volcán con tos')).toBe(false);
    });
});

describe('mixOptions', () => {
    const sketch = { title: 'un volcán con hipo', decoy: 'un puente con vértigo' };

    it('holds the real title once, and ids that follow the shuffled order', () => {
        const options = mixOptions(sketch, { 1: 'A', 2: 'B', 3: 'C' });
        expect(options.map(({ id }) => id)).toEqual([0, 1, 2, 3]);
        expect(options.filter(({ real }) => real).map(({ text }) => text)).toEqual([
            'Un volcán con hipo',
        ]);
    });

    it('can leave the real one in any place', () => {
        const places = new Set<number>();
        for (let i = 0; i < 300; i++) {
            const options = mixOptions(sketch, { 1: 'A', 2: 'B', 3: 'C' });
            places.add(options.findIndex(({ real }) => real));
        }
        expect(places.size).toBe(4);
    });

    it('joins the players who thought of the same', () => {
        const options = mixOptions(sketch, { 1: 'Una tos', 2: 'una  TOS', 3: 'Otra cosa' });
        expect(options.find(({ text }) => text === 'Una tos')?.authors).toEqual([1, 2]);
    });

    it('adds the decoy only to a short list, and never twice', () => {
        const decoys = (titles: Record<number, string>) =>
            mixOptions(sketch, titles).filter(({ real, authors }) => !real && authors.length === 0)
                .length;
        expect(decoys({})).toBe(1);
        expect(decoys({ 1: 'A', 2: 'B' })).toBe(1);
        expect(decoys({ 1: 'A', 2: 'B', 3: 'C' })).toBe(0);
        expect(decoys({ 1: 'Un puente con vértigo' })).toBe(0);
    });

    it('shuffles without losing anything', () => {
        const items = [1, 2, 3, 4, 5];
        expect(shuffle(items).sort()).toEqual(items);
        expect(shuffle(items, () => 0)).toEqual([2, 3, 4, 5, 1]);
        expect(items).toEqual([1, 2, 3, 4, 5]);
    });
});

describe('what phones send', () => {
    it('takes a drawing only when it is one, and from this phase', () => {
        const input = { nonce: 'n', card: 1, strokes: STROKES, done: true };
        expect(readDrawing(input, 'n')).toEqual(input);
        expect(readDrawing({ ...input, done: 'yes' }, 'n')?.done).toBe(false);
        expect(readDrawing(input, 'other')).toBeNull();
        expect(readDrawing({ ...input, card: 2 }, 'n')).toBeNull();
        expect(readDrawing({ ...input, strokes: '<svg>' }, 'n')).toBeNull();
        expect(readDrawing(null, 'n')).toBeNull();
    });

    it('takes a title with something to read', () => {
        expect(readTitle({ nonce: 'n', title: ' hola ' }, 'n')).toBe('Hola');
        expect(readTitle({ nonce: 'n', title: '...' }, 'n')).toBeNull();
        expect(readTitle({ nonce: 'n', title: 3 }, 'n')).toBeNull();
        expect(readTitle({ nonce: 'x', title: 'hola' }, 'n')).toBeNull();
    });

    it('does not let anybody choose their own title, nor the artist vote', () => {
        const options = [option(0, [2]), option(1, [], true)];
        const read = (seat: number, vote: unknown, like: unknown) =>
            readVote({ nonce: 'n', vote, like }, 'n', { options, seat, artist: 1 });
        expect(read(3, 1, 0)).toEqual({ vote: 1, like: 0 });
        expect(read(2, 0, 0)).toBeNull();
        expect(read(1, 1, 0)).toEqual({ vote: null, like: 0 });
        expect(read(3, 9, '0')).toBeNull();
    });

    it('takes a request for a drawing', () => {
        expect(readWant({ nonce: 'n', want: 'x' }, 'n')).toBe('x');
        expect(readWant({ nonce: 'n' }, 'n')).toBeNull();
    });
});

describe('results', () => {
    it('shares the place between equal scores', () => {
        const board = standings({ players: PLAYERS, scores: { 2: 5, 4: 5 } });
        expect(board.map(({ id }) => rankOf(board, id))).toEqual([1, 1, 3]);
        expect(leadersOf(board).map(({ name }) => name)).toEqual(['Bea', 'Leo']);
        expect(leadersOf(standings({ players: PLAYERS, scores: {} }))).toEqual([]);
    });
});

describe('reviveGame', () => {
    const throughStorage = (game: Game): unknown => JSON.parse(JSON.stringify(game));

    it('brings back every phase as it was', () => {
        const drawn = allDraw(newGame());
        const sketch = sketchOf(drawn);
        if (!sketch) throw new Error('No drawing on show');
        const voting = play(drawn, {
            type: 'closeTitle',
            options: mixOptions(sketch, { 2: 'A' }),
        });
        const shown = play(voting, { type: 'closeVote', votes: { 2: 0 }, likes: { 4: 1 } });
        const blank = play(newGame(), { type: 'closeDraw', drawings: {} });
        const final = play(blank, { type: 'next', hands: null });
        for (const game of [newGame(), drawn, voting, shown, blank, final]) {
            expect(reviveGame(throughStorage(game))).toEqual(game);
        }
    });

    it('does not trust a damaged one', () => {
        const game = allDraw(newGame());
        for (const change of [
            { phase: 'lobby' },
            { players: [] },
            { current: 9 },
            { current: -1 },
            { endsAt: null },
            { sketches: [{ ...game.sketches[0], strokes: '??' }] },
            { rules: { drawSeconds: 0, totalRounds: 1 } },
            { phase: 'vote', options: [] },
            { phase: 'reveal', options: [option(0, [], true)] },
        ]) {
            expect(reviveGame({ ...game, ...change })).toBeNull();
        }
        expect(reviveGame(null)).toBeNull();
        expect(reviveGame('game')).toBeNull();
    });
});

describe('content', () => {
    const packs = Object.entries(garabatoContent.packs);
    const phrases = packs.flatMap(([, items]) => items);

    it('has a deck for every pack of the manifest, each enough for a full table', () => {
        expect(packs.map(([id]) => id).sort()).toEqual(
            (garabatoManifest.packs ?? []).map(({ id }) => id).sort(),
        );
        for (const [, items] of packs) {
            expect(items.length).toBeGreaterThanOrEqual(garabatoContent.minItems);
        }
        expect(phrases.length).toBeGreaterThanOrEqual(300);
    });

    it('never tells the same joke twice, and all of them fit', () => {
        const seen: string[] = [];
        for (const phrase of phrases) {
            expect(seen.some((other) => sameTitle(other, phrase))).toBe(false);
            expect(parsePhrase(phrase)).toBe(phrase);
            seen.push(phrase);
        }
    });

    it('rejects lines with nothing to draw', () => {
        expect(parsePhrase('  mi jefe en tanga  ')).toBe('mi jefe en tanga');
        expect(parsePhrase('ay')).toBeNull();
        expect(parsePhrase('......')).toBeNull();
        expect(parsePhrase('a'.repeat(MAX_TITLE_LENGTH + 1))).toBeNull();
    });
});
