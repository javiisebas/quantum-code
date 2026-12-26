import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { codenamesContent, MAX_WORD_LENGTH, parseWord } from './content';
import {
    Action,
    BOARD_SIZE,
    CardColor,
    channelOf,
    clueProblem,
    createGame,
    Deal,
    DEFAULT_RULES,
    fitSpies,
    Game,
    guessersOf,
    nonceOf,
    phaseOf,
    plain,
    publicState,
    randomSpies,
    randomTeams,
    readClue,
    readGuess,
    reducer,
    remainingOf,
    reviveGame,
    rollDeal,
    rulesFrom,
    Team,
    TEAMS,
    teamsAreValid,
} from './domain';
import { codenamesManifest, SETTING } from './manifest';

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

const SIDES: Record<number, Team> = { 1: 'red', 2: 'blue', 3: 'red', 4: 'blue' };
const WORDS = Array.from({ length: BOARD_SIZE }, (_, i) => `palabra${i}x`);

/** 0–8 red, 9–16 blue, 17–23 neutral, 24 the assassin. */
const KEY = Array.from({ length: BOARD_SIZE }, (_, i): CardColor => {
    if (i < 9) return 'red';
    if (i < 17) return 'blue';
    return i < 24 ? 'neutral' : 'assassin';
});
const RED = 0;
const BLUE = 9;
const NEUTRAL = 17;
const ASSASSIN = 24;

const deal: Deal = { nonce: 'n', words: WORDS, key: KEY, first: 'red' };

const play = (game: Game, ...actions: Action[]): Game => actions.reduce(reducer, game);
const clue = (number: number): Action => ({ type: 'clue', text: 'pista', number, now: 0 });
const uncover = (index: number): Action => ({ type: 'uncover', index, seat: 3, now: 0 });
const pass: Action = { type: 'pass', now: 0 };
const undo: Action = { type: 'undo', now: 0 };

const start = (rules = DEFAULT_RULES): Game =>
    reducer(createGame(table(4), rules), {
        type: 'start',
        teams: SIDES,
        spies: { red: 1, blue: 2 },
        deal,
        now: 1_000,
    });

describe('teams', () => {
    it('splits any table in two playable halves with a spymaster each', () => {
        for (
            let count = codenamesManifest.minPlayers;
            count <= codenamesManifest.maxPlayers;
            count++
        ) {
            const players = table(count);
            const teams = randomTeams(players);
            const spies = randomSpies(players, teams);
            expect(teamsAreValid(players, teams)).toBe(true);
            for (const team of TEAMS) expect(teams[spies[team]]).toBe(team);
        }
    });

    it('needs two on each side', () => {
        const lopsided: Record<number, Team> = { 1: 'red', 2: 'red', 3: 'red', 4: 'blue' };
        expect(teamsAreValid(table(4), lopsided)).toBe(false);
        const action: Action = {
            type: 'start',
            teams: lopsided,
            spies: { red: 1, blue: 4 },
            deal,
            now: 0,
        };
        expect(phaseOf(reducer(createGame(table(4)), action))).toBe('setup');
    });

    it('replaces a spymaster who changed sides', () => {
        const moved: Record<number, Team> = { 1: 'blue', 2: 'blue', 3: 'red', 4: 'red' };
        expect(fitSpies(table(4), moved, { red: 1, blue: 2 })).toEqual({ red: 3, blue: 2 });
    });
});

describe('dealing', () => {
    it('gives the first team one word more, and one assassin', () => {
        for (const firstTeamWords of [7, 9]) {
            const { key, words } = rollDeal(WORDS, 'blue', { ...DEFAULT_RULES, firstTeamWords });
            const count = (color: CardColor) => key.filter((entry) => entry === color).length;
            expect(key).toHaveLength(BOARD_SIZE);
            expect(words).toHaveLength(BOARD_SIZE);
            expect(count('blue')).toBe(firstTeamWords);
            expect(count('red')).toBe(firstTeamWords - 1);
            expect(count('assassin')).toBe(1);
        }
    });

    it('reads the rules from the settings', () => {
        const values: Record<string, string> = { [SETTING.length]: 'short', [SETTING.clock]: '90' };
        expect(rulesFrom({ choice: (id) => values[id] ?? '' })).toEqual({
            firstTeamWords: 7,
            clockSeconds: 90,
        });
    });
});

describe('a turn', () => {
    it('allows one guess more than the number and then changes hands', () => {
        let game = play(start(), clue(1), uncover(RED));
        expect(game.position).toMatchObject({ phase: 'guess', active: 'red', guessesLeft: 1 });
        game = reducer(game, uncover(RED + 1));
        expect(game.position).toMatchObject({ phase: 'clue', active: 'blue', clue: null });
        expect(remainingOf(game)).toEqual({ red: 7, blue: 8 });
    });

    it('ends on a neutral, on a rival word and on a pass', () => {
        for (const action of [uncover(NEUTRAL), uncover(BLUE), pass]) {
            const game = play(start(), clue(3), action);
            expect(game.position).toMatchObject({ phase: 'clue', active: 'blue' });
        }
    });

    it('ignores what does not belong to the moment', () => {
        const fresh = start();
        expect(reducer(fresh, uncover(RED))).toBe(fresh);
        expect(reducer(fresh, pass)).toBe(fresh);
        const guessing = play(fresh, clue(2), uncover(RED));
        expect(reducer(guessing, clue(2))).toBe(guessing);
        expect(reducer(guessing, uncover(RED))).toBe(guessing);
        expect(reducer(guessing, uncover(99))).toBe(guessing);
    });

    it('restarts the clock only when the turn moves on', () => {
        const timed = start({ ...DEFAULT_RULES, clockSeconds: 60 });
        expect(timed.endsAt).toBe(61_000);
        const guessing = reducer(timed, { type: 'clue', text: 'x', number: 2, now: 5_000 });
        expect(guessing.endsAt).toBe(65_000);
        const hit = reducer(guessing, { type: 'uncover', index: RED, seat: null, now: 9_000 });
        expect(hit.endsAt).toBe(65_000);
        expect(reducer(hit, { type: 'pass', now: 10_000 }).endsAt).toBe(70_000);
    });

    it('hands the key to a team-mate when the spymaster is gone', () => {
        const game = reducer(start(), { type: 'swapSpy', now: 0 });
        expect(game.spies).toEqual({ red: 3, blue: 2 });
        expect(guessersOf(game, 'red').map(({ seat }) => seat)).toEqual([1]);
    });
});

describe('the end', () => {
    it('gives the match to the rival on the assassin', () => {
        const game = play(start(), clue(1), uncover(ASSASSIN));
        expect(game.position).toMatchObject({ phase: 'final', winner: 'blue', ending: 'assassin' });
    });

    it('is won with the last word, also on the last guess', () => {
        const all = Array.from({ length: 9 }, (_, i) => uncover(RED + i));
        const game = play(start(), clue(8), ...all);
        expect(game.position).toMatchObject({ phase: 'final', winner: 'red', ending: 'complete' });
    });

    it('can be given away by uncovering the last word of the rival', () => {
        let game = start();
        for (let i = 0; i < 8; i++) {
            game = play(game, clue(1), uncover(BLUE + i));
            if (i < 7) game = play(game, clue(1), pass);
        }
        expect(game.position).toMatchObject({ phase: 'final', winner: 'blue', ending: 'gift' });
    });

    it('counts the win once settled, then swaps spymasters for the rematch', () => {
        const over = play(start(), clue(1), uncover(ASSASSIN));
        expect(over.wins).toEqual({ red: 0, blue: 0 });
        const rematch: Action = { type: 'rematch', deal: { ...deal, first: 'blue' }, now: 0 };
        expect(reducer(over, rematch)).toBe(over);
        const settled = play(over, { type: 'settle' }, { type: 'settle' });
        expect(settled.wins).toEqual({ red: 0, blue: 1 });
        const again = reducer(settled, rematch);
        expect(again.position).toMatchObject({ phase: 'clue', active: 'blue' });
        expect(again.spies).toEqual({ red: 3, blue: 4 });
        expect(again.wins).toEqual({ red: 0, blue: 1 });
        expect(again.step).toBeGreaterThan(settled.step);
    });

    it('keeps the score only while the teams are the same', () => {
        const ready = play(
            start(),
            clue(1),
            uncover(ASSASSIN),
            { type: 'settle' },
            { type: 'editTeams' },
        );
        expect(phaseOf(ready)).toBe('setup');
        const begin = (teams: Record<number, Team>): Game =>
            reducer(ready, { type: 'start', teams, spies: ready.spies, deal, now: 0 });
        expect(begin(SIDES).wins).toEqual({ red: 0, blue: 1 });
        expect(begin({ 1: 'red', 2: 'red', 3: 'blue', 4: 'blue' }).wins).toEqual({
            red: 0,
            blue: 0,
        });
    });
});

describe('undo', () => {
    it('takes back one move, even a lost match, and never reuses a nonce', () => {
        const before = play(start(), clue(2), uncover(RED));
        for (const action of [uncover(ASSASSIN), uncover(NEUTRAL), pass]) {
            const after = reducer(before, action);
            const back = reducer(after, undo);
            expect(back.position).toEqual({ ...before.position, last: null });
            expect(new Set([before, after, back].map(nonceOf)).size).toBe(3);
            expect(reducer(back, undo)).toBe(back);
        }
    });

    it('takes back a clue with a typo', () => {
        const game = play(start(), clue(2), undo);
        expect(game.position).toMatchObject({ phase: 'clue', clue: null, clues: [] });
    });

    it('is over once the key has been shown', () => {
        const game = play(start(), clue(1), uncover(ASSASSIN), { type: 'settle' });
        expect(reducer(game, undo)).toBe(game);
    });
});

describe('clues', () => {
    const words = ['Playa', 'ratón', 'Nueva York', 'luz'];
    const all = () => true;

    it('accepts one word that is not on the board', () => {
        for (const fine of ['mar', 'Verano', 'ex-novio', 'ñu', 'soleado', '4x4']) {
            expect(clueProblem(fine, words, all)).toBeNull();
        }
    });

    it('rejects phrases, junk and the words in play, also in plural or without accents', () => {
        for (const bad of ['', 'dos palabras', '¡¡!!', '123', 'playa', 'PLAYAS', 'raton']) {
            expect(clueProblem(bad, words, all)).not.toBeNull();
        }
        for (const bad of ['ratones', 'luz', 'york', 'nueva']) {
            expect(clueProblem(bad, words, all)).not.toBeNull();
        }
        expect(clueProblem('x'.repeat(40), words, all)).not.toBeNull();
    });

    it('frees a word once it has been uncovered', () => {
        expect(clueProblem('playa', words, (index) => index !== 0)).toBeNull();
    });
});

describe('what phones send', () => {
    const revealed = WORDS.map((_, index) => index === 3);

    it('only counts for the step it was sent in', () => {
        const input = { nonce: 'old', act: 'uncover', card: 1 };
        expect(readGuess(input, 'new', revealed)).toBeNull();
        expect(readGuess(input, 'old', revealed)).toEqual(input);
    });

    it('is checked field by field', () => {
        const guess = (value: object) => readGuess({ nonce: 'n', ...value }, 'n', revealed);
        expect(guess({ act: 'uncover', card: 3 })).toBeNull();
        expect(guess({ act: 'uncover', card: 25 })).toBeNull();
        expect(guess({ act: 'uncover', card: null })).toBeNull();
        expect(guess({ act: 'explode', card: 1 })).toBeNull();
        expect(guess({ act: 'point', card: '1' })).toEqual({
            nonce: 'n',
            act: 'point',
            card: null,
        });
        expect(guess({ act: 'pass' })).toEqual({ nonce: 'n', act: 'pass', card: null });
        expect(readGuess(null, 'n', revealed)).toBeNull();

        const said = (clueText: unknown, number: unknown) =>
            readClue({ nonce: 'n', clue: clueText, number }, 'n', WORDS, revealed);
        expect(said(' mar ', 2)).toEqual({ nonce: 'n', clue: 'mar', number: 2 });
        expect(said('', 2)).toEqual({ nonce: 'n', clue: '', number: 2 });
        expect(said('mar', 0)).toBeNull();
        expect(said('mar', 10)).toBeNull();
        expect(said('dos palabras', 1)).toBeNull();
        expect(said(WORDS[0], 1)).toBeNull();
        expect(said(7, 1)).toBeNull();
    });
});

describe('the public state', () => {
    const bucket = (n: number) => 5_000 + n;

    it('never carries a hidden colour until the match is settled', () => {
        const game = play(start(), clue(2), uncover(RED));
        const state = publicState(game, {}, bucket);
        expect(state.colors.filter((color) => color !== null)).toEqual(['red']);
        expect(JSON.stringify(state)).not.toContain('assassin');

        const over = reducer(game, uncover(ASSASSIN));
        expect(publicState(over, {}, bucket).colors.filter(Boolean)).toHaveLength(2);
        expect(publicState(reducer(over, { type: 'settle' }), {}, bucket).colors).toEqual(KEY);
    });

    it('stays inside the channels of the session', () => {
        expect(channelOf(999)).toBe(999);
        expect(channelOf(1_000)).toBe(0);
    });
});

describe('after a reload', () => {
    it('comes back the same from every moment', () => {
        const lost = play(start(), clue(1), uncover(ASSASSIN));
        const moments = [
            createGame(table(4)),
            start({ ...DEFAULT_RULES, clockSeconds: 60 }),
            play(start(), clue(2)),
            play(start(), clue(2), uncover(RED)),
            play(start(), clue(2), pass),
            lost,
            reducer(lost, { type: 'settle' }),
            play(lost, { type: 'settle' }, { type: 'editTeams' }),
        ];
        for (const game of moments) {
            expect(reviveGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
        }
    });

    it('refuses what does not add up', () => {
        const game = play(start(), clue(2));
        for (const broken of [
            null,
            {},
            { ...game, players: [] },
            { ...game, deal: null },
            { ...game, deal: { ...deal, key: KEY.slice(1) } },
            { ...game, spies: { red: 2, blue: 2 } },
            { ...game, position: { ...game.position, revealed: [] } },
            { ...game, position: { ...game.position, clue: null } },
            { ...game, position: 'final' },
            { ...game, step: -1 },
        ]) {
            expect(reviveGame(broken)).toBeNull();
        }
    });
});

describe('content', () => {
    const words = Object.values(codenamesContent.packs).flat();

    it('has a deck for every pack in the manifest', () => {
        const ids = (codenamesManifest.packs ?? []).map((pack) => pack.id);
        expect(Object.keys(codenamesContent.packs).sort()).toEqual([...ids].sort());
        for (const pack of Object.values(codenamesContent.packs)) {
            expect(pack.length).toBeGreaterThanOrEqual(BOARD_SIZE);
        }
    });

    it('repeats no word and fits every one on a card', () => {
        expect(words.length).toBeGreaterThanOrEqual(700);
        const singular = (word: string) => plain(word).replace(/s$/, '');
        expect(new Set(words.map(singular)).size).toBe(words.length);
        for (const word of words) expect(parseWord(word)).toBe(word);
    });

    it('reads the words of the table, one per line', () => {
        expect(parseWord('  mi   suegra ')).toBe('mi suegra');
        expect(parseWord('')).toBeNull();
        expect(parseWord('123')).toBeNull();
        expect(parseWord('una dos tres')).toBeNull();
        expect(parseWord('x'.repeat(MAX_WORD_LENGTH + 1))).toBeNull();
    });
});
