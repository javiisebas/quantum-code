import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { pistaUnicaContent } from './content';
import {
    bestClashes,
    cardsSpent,
    clueProblem,
    cluesPerPlayer,
    COMPARE_SECONDS,
    compareClues,
    createGame,
    expectedGivers,
    type Game,
    giversOf,
    hitsOf,
    isLastCard,
    majorityOf,
    makeCard,
    ratingFor,
    readInput,
    reducer,
    reviveGame,
    type Rules,
    rulesFrom,
    stepOf,
    trackOf,
    wordsPerCard,
} from './domain';
import { pistaUnicaManifest, SETTING } from './manifest';

const RULES: Rules = { cards: 7, clueSeconds: 60, pick: false };

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

const card = (nonce = 'n', words = ['Puente']) => ({ nonce, words });

const start = (count = 4, rules = RULES): Game => createGame(table(count), rules, card(), 1_000);

/** Everybody writes a different clue, unless told otherwise. */
const withClues = (game: Game, clues?: Record<number, string[]>): Game => {
    const own = [
        'arco',
        'dentista',
        'fiesta',
        'romano',
        'agua',
        'colgar',
        'peaje',
        'salto',
        'viga',
    ];
    return reducer(game, {
        type: 'closeClues',
        clues:
            clues ??
            Object.fromEntries(giversOf(game).map(({ seat }, index) => [seat, [own[index]]])),
        now: 5_000,
    });
};

const toGuess = (game: Game): Game => reducer(withClues(game), { type: 'closeCompare', flips: {} });

const next = (game: Game, nonce = 'next'): Game =>
    reducer(game, { type: 'next', card: card(nonce), now: 9_000 });

const answer = (game: Game, text: string): Game => reducer(toGuess(game), { type: 'guess', text });

describe('a card', () => {
    it('goes from the clues to the answer, and on to the next guesser', () => {
        const clues = start();
        expect(clues).toMatchObject({ phase: 'clues', word: 'Puente', guesser: 1, endsAt: 61_000 });

        const compare = withClues(clues);
        expect(compare).toMatchObject({
            phase: 'compare',
            endsAt: 5_000 + COMPARE_SECONDS * 1_000,
        });
        expect(compare.clues.every((clue) => clue.kept)).toBe(true);

        const result = reducer(reducer(compare, { type: 'closeCompare', flips: {} }), {
            type: 'guess',
            text: 'puentes',
        });
        expect(result.phase).toBe('result');
        expect(result.history).toMatchObject([{ word: 'Puente', guesser: 1, outcome: 'hit' }]);
        expect(next(result)).toMatchObject({ phase: 'clues', guesser: 2, turn: result.turn + 1 });
    });

    it('has no deadline when the clock is off', () => {
        expect(start(4, { ...RULES, clueSeconds: 0 }).endsAt).toBeNull();
    });

    it('lets the player after the guesser choose among three', () => {
        const words = ['Puente', 'Faro', 'Luna'];
        const game = createGame(table(3), { ...RULES, pick: true }, card('n', words), 0);
        expect(game).toMatchObject({ phase: 'choose', word: null, picker: 2 });
        expect(reducer(game, { type: 'pick', index: 7, now: 0 })).toBe(game);
        expect(reducer(game, { type: 'pick', index: 1, now: 0 })).toMatchObject({
            phase: 'clues',
            word: 'Faro',
        });
    });

    it('waits for at least one clue, and does with the ones there are', () => {
        const game = start();
        expect(withClues(game, {})).toBe(game);
        expect(withClues(game, { 3: ['arco'] })).toMatchObject({
            phase: 'compare',
            missed: { 2: 1, 3: 0, 4: 1 },
        });
    });

    it('never takes a clue from the guesser', () => {
        expect(withClues(start(), { 1: ['arco'], 2: ['peaje'] }).clues).toHaveLength(1);
    });

    it('is over for free when every clue falls', () => {
        const twins = withClues(start(), { 2: ['río'], 3: ['ríos'], 4: ['RIO'] });
        const result = reducer(twins, { type: 'closeCompare', flips: {} });
        expect(result.history[0].outcome).toBe('blank');
        expect(cardsSpent(trackOf(result.history), 7)).toBe(1);
    });

    it('can be given another word or another guesser, at no cost', () => {
        const swapped = reducer(start(), { type: 'swap', card: card('b', ['Faro']), now: 0 });
        expect(swapped).toMatchObject({ guesser: 1, word: 'Faro', turn: 2, history: [] });
        const skipped = reducer(start(), { type: 'skip', card: card('b', ['Faro']), now: 0 });
        expect(skipped).toMatchObject({ guesser: 2, word: 'Faro', turn: 2, history: [] });
    });
});

describe('comparing', () => {
    it('cancels every clue that meets another, and says why', () => {
        const clues = compareClues(
            [
                { seat: 2, text: 'Gatos' },
                { seat: 3, text: 'gata' },
                { seat: 4, text: 'panadero' },
                { seat: 5, text: 'panadería' },
                { seat: 6, text: 'puentecito' },
                { seat: 7, text: 'arco' },
            ],
            'Puente',
        );
        expect(clues.map(({ flaw }) => flaw)).toEqual([
            { kind: 'repeated' },
            { kind: 'repeated' },
            { kind: 'similar', to: 'panadería' },
            { kind: 'similar', to: 'panadero' },
            { kind: 'word' },
            null,
        ]);
        expect(clues.filter(({ kept }) => kept).map(({ text }) => text)).toEqual(['arco']);
    });

    it('is overruled by more than half of the clue givers, in both directions', () => {
        const game = withClues(start(), { 2: ['río'], 3: ['río'], 4: ['arco'] });
        expect(majorityOf(game)).toBe(2);
        const flips = { 2: [0, 2], 3: [0], 4: [2] };
        const { clues, phase } = reducer(game, { type: 'closeCompare', flips });
        expect(phase).toBe('guess');
        expect(clues.map(({ kept }) => kept)).toEqual([true, false, false]);
    });

    it('stops a clue that could never count before it is sent', () => {
        expect(clueProblem('  ', 'Puente')).toBe('empty');
        expect(clueProblem('dos palabras', 'Puente')).toBe('spaces');
        expect(clueProblem('PUENTES', 'Puente')).toBe('word');
        expect(clueProblem('arco', 'Puente')).toBeNull();
    });
});

describe('the score', () => {
    it('takes the next card with a miss, and nothing with a pass', () => {
        expect(cardsSpent(['hit', 'miss', 'pass', 'blank'], 10)).toBe(5);
        expect(cardsSpent(['pass', 'pass', 'miss'], 3)).toBe(3);
        expect(hitsOf(['hit', 'miss', 'hit'])).toBe(2);
    });

    it('turns a miss into a hit when the table forgives it', () => {
        const missed = answer(start(), 'pasarela');
        expect(missed.history[0]).toMatchObject({ outcome: 'miss', forgiven: false });
        const forgiven = reducer(missed, { type: 'forgive' });
        expect(forgiven.history).toMatchObject([{ outcome: 'hit', forgiven: true }]);
        expect(reducer(forgiven, { type: 'forgive' })).toBe(forgiven);
        const passed = reducer(toGuess(start()), { type: 'pass' });
        expect(reducer(passed, { type: 'forgive' })).toBe(passed);
    });

    it('has something to say about any score', () => {
        expect(ratingFor(10, 10).title).not.toBe(ratingFor(9, 10).title);
        expect(ratingFor(0, 7).title).not.toBe(ratingFor(1, 13).title);
        for (let hits = 0; hits <= 13; hits += 1) expect(ratingFor(hits, 13).text).not.toBe('');
    });

    it('remembers the clues that most people had at once', () => {
        const first = withClues(start(6), {
            2: ['río'],
            3: ['ríos'],
            4: ['río'],
            5: ['arco'],
            6: ['arcos'],
        });
        const { history } = reducer(first, { type: 'closeCompare', flips: {} });
        expect(bestClashes(history, 5)).toEqual([
            { word: 'Puente', text: 'río', seats: [2, 3, 4] },
            { word: 'Puente', text: 'arco', seats: [5, 6] },
        ]);
        expect(bestClashes(history, 1)).toHaveLength(1);
    });
});

describe('a whole game', () => {
    it.each([3, 4, 10])('ends after its cards with %i players', (count) => {
        let game = start(count);
        for (let played = 1; played < RULES.cards; played += 1) {
            game = next(answer(game, 'puente'), `n${played}`);
        }
        game = answer(game, 'puente');
        expect(isLastCard(game)).toBe(true);
        expect(next(game)).toBe(game);
        const final = reducer(game, { type: 'end' });
        expect(final.phase).toBe('final');
        expect(hitsOf(trackOf(final.history))).toBe(RULES.cards);

        const again = reducer(final, { type: 'restart', card: card('again'), now: 0 });
        expect(again).toMatchObject({ phase: 'clues', history: [], turn: final.turn + 1 });
        expect(again.guesser).not.toBe(final.guesser);
        expect(again.picker).not.toBe(again.guesser);
    });

    it('is shorter when they miss', () => {
        let game = start();
        for (let i = 0; i < 3; i += 1) game = next(answer(game, 'cuchara'), `n${i}`);
        game = answer(game, 'cuchara');
        expect(game.history).toHaveLength(4);
        expect(reducer(game, { type: 'end' }).phase).toBe('final');
    });

    it('asks for two clues each when only two can give them', () => {
        expect(cluesPerPlayer(3)).toBe(2);
        expect(cluesPerPlayer(4)).toBe(1);
        expect(withClues(start(3), { 2: ['a', 'b'], 3: ['c', 'd'] }).clues).toHaveLength(4);
    });
});

describe('a player who has left', () => {
    /** Two cards in which seat 4 says nothing. */
    const abandoned = (): Game => {
        let game = start();
        for (const nonce of ['a', 'b']) {
            const others = giversOf(game).filter(({ seat }) => seat !== 4);
            const clues = Object.fromEntries(others.map(({ seat }) => [seat, [`pista${seat}`]]));
            const compared = reducer(withClues(game, clues), { type: 'closeCompare', flips: {} });
            game = next(reducer(compared, { type: 'pass' }), nonce);
        }
        return game;
    };

    it('stops being waited for, and does not get to guess', () => {
        const game = abandoned();
        expect(game.guesser).toBe(3);
        expect(expectedGivers(game).map(({ seat }) => seat)).toEqual([1, 2]);
        const gone = withClues(game, { 1: ['arco'] });
        const passed = reducer(reducer(gone, { type: 'closeCompare', flips: {} }), {
            type: 'pass',
        });
        expect(next(passed).guesser).toBe(1);
    });

    it('is back as soon as they answer', () => {
        const game = withClues(abandoned(), { 4: ['arco'] });
        expect(expectedGivers(game).map(({ seat }) => seat)).toContain(4);
    });

    it('waits for everybody when all of them have gone quiet', () => {
        expect(expectedGivers({ ...start(), missed: { 2: 5, 3: 5, 4: 5 } })).toHaveLength(3);
    });
});

describe('what comes from a phone', () => {
    it('reads the well-formed and drops what is not a word', () => {
        expect(
            readInput({ nonce: 'n', kind: 'clues', clues: [' arco ', 'dos cosas', 7, '!!'] }, 'n'),
        ).toEqual({ nonce: 'n', kind: 'clues', clues: ['arco'] });
        expect(readInput({ nonce: 'n', kind: 'compare', flips: [1, 1, 'x'], ok: 1 }, 'n')).toEqual({
            nonce: 'n',
            kind: 'compare',
            flips: [1],
            ok: false,
        });
        expect(readInput({ nonce: 'n', kind: 'guess', text: 'x'.repeat(200) }, 'n')).toMatchObject({
            text: 'x'.repeat(40),
        });
    });

    it.each([
        null,
        'arco',
        { kind: 'pass' },
        { nonce: 'old', kind: 'pass' },
        { nonce: 'n', kind: 'nope' },
        { nonce: 'n', kind: 'pick', index: -1 },
        { nonce: 'n', kind: 'clues', clues: 'arco' },
        { nonce: 'n', kind: 'clues', clues: [] },
        { nonce: 'n', kind: 'compare' },
        { nonce: 'n', kind: 'guess', text: ' ¡! ' },
    ])('rejects %j', (value) => {
        expect(readInput(value, 'n')).toBeNull();
    });

    it('stays inside the channels a session has', () => {
        expect(stepOf(999)).toBe(999);
        expect(stepOf(1_000)).toBe(0);
    });
});

describe('after a reload', () => {
    const pick = createGame(table(3), { ...RULES, pick: true }, card('n', ['Faro', 'Luna']), 0);
    const result = answer(start(), 'pasarela');
    it.each([
        ['choose', pick],
        ['clues', start()],
        ['compare', withClues(start(), { 2: ['río'], 3: ['río'], 4: ['puentecito'] })],
        ['guess', toGuess(start())],
        ['result', result],
        ['next card', next(result)],
    ])('brings back a game in %s', (_, game) => {
        expect(reviveGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
    });

    it.each([
        null,
        {},
        { ...start(), phase: 'nope' },
        { ...start(), players: table(2) },
        { ...start(), guesser: 9 },
        { ...start(), word: null },
        { ...start(), card: { nonce: 'n', words: [] } },
        { ...start(), rules: { ...RULES, cards: 0 } },
        { ...toGuess(start()), clues: [] },
        { ...result, history: [{ word: 'Puente' }] },
        { ...start(), missed: { 2: 'many' } },
    ])('does not trust the rest', (raw) => {
        expect(reviveGame(raw)).toBeNull();
    });
});

describe('the options', () => {
    const defaults = (id: string): string => {
        const setting = pistaUnicaManifest.settings?.find((other) => other.id === id);
        return setting?.kind === 'choice' ? setting.default : '';
    };

    it('reads the defaults of the manifest', () => {
        expect(rulesFrom({ choice: defaults })).toEqual({
            cards: 10,
            clueSeconds: 60,
            pick: false,
        });
    });

    it('draws three words only when there is something to choose', () => {
        const pick = rulesFrom({
            choice: (id) => (id === SETTING.wordChoice ? 'pick' : defaults(id)),
        });
        expect(wordsPerCard(pick)).toBe(3);
        expect(wordsPerCard(RULES)).toBe(1);
        expect(makeCard(['a']).nonce).not.toBe(makeCard(['a']).nonce);
    });
});

describe('the words', () => {
    const all = Object.values(pistaUnicaContent.packs).flat();

    it('has a deck for each pack of the manifest', () => {
        expect(Object.keys(pistaUnicaContent.packs)).toEqual(
            pistaUnicaManifest.packs?.map(({ id }) => id),
        );
        for (const deck of Object.values(pistaUnicaContent.packs)) {
            expect(deck.length).toBeGreaterThanOrEqual(pistaUnicaContent.minItems);
        }
        expect(all.length).toBeGreaterThanOrEqual(400);
    });

    it('has no word twice, and all of them could be written by hand', () => {
        expect(new Set(all.map(pistaUnicaContent.idOf)).size).toBe(all.length);
        for (const word of all) expect(pistaUnicaContent.custom?.parseLine(word)).toBe(word);
    });

    it('takes short names from the table and rejects the rest', () => {
        const parse = pistaUnicaContent.custom?.parseLine;
        expect(parse?.('  La furgoneta   de Paco ')).toBe('La furgoneta de Paco');
        for (const line of ['', ' ', '¿?', 'x', 'una frase que no cabe en la carta']) {
            expect(parse?.(line)).toBeNull();
        }
    });
});
