import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { camaleonContent } from './content';
import {
    accusedOf,
    cleanWord,
    createGame,
    type Deal,
    type Game,
    isOver,
    type Phase,
    publicState,
    readChoice,
    readGuess,
    readSaid,
    readVote,
    readWord,
    reducer,
    reviveGame,
    rollDeal,
    type Rules,
    rulesFrom,
    secretsOf,
    standings,
    stepOf,
} from './domain';
import { camaleonManifest, SETTING } from './manifest';
import { BOARD_SIZE } from './topic';

const TOPICS = Object.values(camaleonContent.packs).flat();
const RULES: Rules = { clueMode: 'aloud', playerPicks: false, voteSeconds: 60, target: 6 };
const NOW = 1_000;

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

/** Player 2 is the chameleon and the secret word is the sixth. */
const deal = (over: Partial<Deal> = {}): Deal => ({
    nonce: 'n',
    topics: [TOPICS[0]],
    cell: 5,
    chameleon: 2,
    order: [3, 2, 1, 4],
    ...over,
});

const newGame = (rules: Partial<Rules> = {}, over: Partial<Deal> = {}): Game =>
    createGame(table(4), { ...RULES, ...rules }, deal(over));

const speakAll = (game: Game): Game =>
    game.deal.order.reduce((g, seat) => reducer(g, { type: 'spoke', seat, now: NOW }), game);

const vote = (votes: Record<number, number>, game = speakAll(newGame())): Game =>
    reducer(game, { type: 'closeVote', votes });

const CAUGHT = { 1: 2, 2: 1, 3: 2, 4: 2 };
const caught = () => vote(CAUGHT);

const see = (game: Game) => publicState(game, { bucket: (n) => 5_000 + n, ready: [], pointing: 3 });

/** One game in each phase, reached by playing. */
const inEveryPhase = (): Record<Phase, Game> => {
    const result = reducer(caught(), { type: 'guess', cell: 0 });
    return {
        pick: newGame({}, { topics: [TOPICS[0], TOPICS[1]] }),
        clues: newGame(),
        vote: speakAll(newGame()),
        guess: caught(),
        result,
        final: reducer({ ...result, scores: { 1: 6 } }, { type: 'finish' }),
    };
};

describe('a round', () => {
    it('starts by choosing only when there are two themes', () => {
        expect(newGame().phase).toBe('clues');
        const game = newGame({}, { topics: [TOPICS[0], TOPICS[1]] });
        expect(game.phase).toBe('pick');
        expect(reducer(game, { type: 'pick', choice: 2 })).toBe(game);
        expect(reducer(game, { type: 'pick', choice: 1 })).toMatchObject({
            phase: 'clues',
            choice: 1,
        });
    });

    it('gives the floor in order and then opens the vote with its clock', () => {
        const game = newGame();
        expect(reducer(game, { type: 'spoke', seat: 1, now: NOW })).toBe(game);
        expect(reducer(game, { type: 'spoke', seat: 3, now: NOW }).spoken).toBe(1);
        expect(speakAll(game)).toMatchObject({ phase: 'vote', voteEndsAt: NOW + 60_000 });
        expect(speakAll(newGame({ voteSeconds: 0 })).voteEndsAt).toBeNull();
    });

    it('shows the typed words all at once', () => {
        const words = { 1: 'pata', 3: 'selva' };
        const typed = reducer(newGame({ clueMode: 'typed' }), { type: 'words', words, now: NOW });
        expect(typed).toMatchObject({ phase: 'vote', words });
        expect(reducer(newGame(), { type: 'words', words, now: NOW }).phase).toBe('clues');
    });

    it('can change theme only before anybody speaks', () => {
        const fresh = deal({ nonce: 'other' });
        const game = newGame();
        expect(reducer(game, { type: 'redeal', deal: fresh })).toMatchObject({
            turn: 1,
            hand: 1,
            deal: fresh,
        });
        const started = reducer(game, { type: 'spoke', seat: 3, now: NOW });
        expect(reducer(started, { type: 'redeal', deal: fresh })).toBe(started);
    });
});

describe('the vote', () => {
    it('points at the most voted, and at nobody when tied or empty', () => {
        expect(accusedOf(CAUGHT)).toBe(2);
        expect(accusedOf({ 1: 2, 2: 1 })).toBeNull();
        expect(accusedOf({})).toBeNull();
    });

    it('gives a caught chameleon one last shot', () => {
        expect(caught()).toMatchObject({ phase: 'guess', scores: {} });
    });

    it('pays an escape, and whoever saw through it', () => {
        const wrong = vote({ 1: 3, 2: 3, 3: 2, 4: 3 });
        expect(wrong.result).toEqual({ outcome: 'escaped', guess: null, gained: { 2: 2, 3: 1 } });
        expect(vote({ 1: 2, 2: 1 }).result?.gained).toEqual({ 1: 1, 2: 2 });
        expect(vote({}).result?.gained).toEqual({ 2: 2 });
    });
});

describe('the last shot', () => {
    it('pays the chameleon when it is right', () => {
        expect(reducer(caught(), { type: 'guess', cell: 5 }).result).toEqual({
            outcome: 'guessed',
            guess: 5,
            gained: { 2: 1 },
        });
    });

    it.each([0, null])('pays everybody else when it is %j', (cell) => {
        expect(reducer(caught(), { type: 'guess', cell }).result).toEqual({
            outcome: 'failed',
            guess: cell,
            gained: { 1: 2, 3: 2, 4: 2 },
        });
    });
});

describe('the game', () => {
    it('adds rounds up until somebody reaches the target', () => {
        const first = reducer(caught(), { type: 'guess', cell: 0 });
        expect(isOver(first)).toBe(false);
        expect(reducer(first, { type: 'finish' })).toBe(first);

        const second = reducer(first, { type: 'next', deal: deal({ nonce: 'm' }) });
        expect(second).toMatchObject({ phase: 'clues', hand: 2, turn: 1, votes: {}, result: null });
        expect(second.scores).toEqual({ 1: 2, 2: 0, 3: 2, 4: 2 });
    });

    it('ends, and a rematch keeps counting channels', () => {
        const { result, final } = inEveryPhase();
        const over = { ...result, scores: { 1: 6 } };
        expect(reducer(over, { type: 'next', deal: deal() })).toBe(over);
        expect(final.phase).toBe('final');
        expect(reducer(final, { type: 'restart', deal: deal() })).toMatchObject({
            phase: 'clues',
            hand: 1,
            turn: final.turn + 1,
            scores: {},
        });
    });

    it('lets equal scores share the place', () => {
        const board = standings({ players: table(3), scores: { 1: 1, 2: 4, 3: 4 } });
        expect(board.map(({ seat, rank }) => [seat, rank])).toEqual([
            [2, 1],
            [3, 1],
            [1, 3],
        ]);
    });

    it('never uses a channel twice', () => {
        const phases = ['pick', 'clues', 'vote', 'guess'] as const;
        const steps = [0, 1, 2].flatMap((turn) => phases.map((phase) => stepOf(turn, phase)));
        expect(new Set(steps).size).toBe(steps.length);
    });
});

describe('what each one gets to know', () => {
    it('tells everybody the word but the chameleon', () => {
        expect(secretsOf(newGame())).toEqual({
            1: { nonce: 'n', cell: 5 },
            2: { nonce: 'n', cell: null },
            3: { nonce: 'n', cell: 5 },
            4: { nonce: 'n', cell: 5 },
        });
        expect(secretsOf(inEveryPhase().pick)).toBeNull();
    });

    it('keeps the chameleon and the word out of the public state until their moment', () => {
        const games = inEveryPhase();
        for (const phase of ['pick', 'clues', 'vote'] as const) {
            expect(see(games[phase])).toMatchObject({ chameleon: null, cell: null, votes: {} });
        }
        expect(see(games.guess)).toMatchObject({ chameleon: 2, cell: null, pointing: 3 });
        expect(see(games.result)).toMatchObject({ chameleon: 2, cell: 5 });
    });
});

describe('what comes from a phone', () => {
    const players = table(3);

    it('is ignored when it belongs to another round', () => {
        expect(readChoice({ nonce: 'old', choice: 0 }, 'n', 2)).toBeNull();
        expect(readSaid({ nonce: 'old', said: true }, 'n')).toBe(false);
        expect(readWord({ nonce: 'old', word: 'selva' }, 'n', [])).toBeNull();
        expect(readVote({ nonce: 'old', vote: 2 }, 'n', 1, players)).toBeNull();
        expect(readGuess({ nonce: 'old', cell: 2, sure: true }, 'n')).toBeNull();
    });

    it('is read when it makes sense', () => {
        expect(readChoice({ nonce: 'n', choice: 1 }, 'n', 2)).toBe(1);
        expect(readChoice({ nonce: 'n', choice: 2 }, 'n', 2)).toBeNull();
        expect(readSaid({ nonce: 'n', said: true }, 'n')).toBe(true);
        expect(readGuess({ nonce: 'n', cell: 15 }, 'n')).toEqual({ cell: 15, sure: false });
        expect(readGuess({ nonce: 'n', cell: BOARD_SIZE }, 'n')).toBeNull();
        for (const junk of [undefined, null, 7, 'x', []]) expect(readGuess(junk, 'n')).toBeNull();
    });

    it('cannot vote for itself, for a stranger, or keep a vote taken back', () => {
        expect(readVote({ nonce: 'n', vote: 2 }, 'n', 1, players)).toBe(2);
        for (const vote of [1, 9, null, '2']) {
            expect(readVote({ nonce: 'n', vote }, 'n', 1, players)).toBeNull();
        }
    });

    it('cannot copy a word from the board', () => {
        expect(cleanWord('  de   la selva ', ['León'])).toBe('de la selva');
        for (const word of ['', '   ', 'LEON', 'x'.repeat(21)]) {
            expect(cleanWord(word, ['León'])).toBeNull();
        }
    });
});

describe('rollDeal', () => {
    it('keeps every word, seat and theme', () => {
        const players = table(12);
        for (let i = 0; i < 50; i++) {
            const rolled = rollDeal([TOPICS[0], TOPICS[1]], players, 4);
            expect(rolled.topics.map(({ words }) => [...words].sort())).toEqual(
                [TOPICS[0], TOPICS[1]].map(({ words }) => [...words].sort()),
            );
            expect([...rolled.order].sort((a, b) => a - b)).toEqual(players.map((p) => p.seat));
            expect(rolled.order).toContain(rolled.chameleon);
            expect(reviveGame(createGame(players, RULES, rolled))).not.toBeNull();
        }
    });
});

describe('reviveGame', () => {
    it('brings back a game in any phase', () => {
        for (const game of Object.values(inEveryPhase())) {
            expect(reviveGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
        }
    });

    it.each([
        ['nothing', null],
        ['another shape', { phase: 'clues' }],
        ['an unknown phase', { ...newGame(), phase: 'lobby' }],
        ['a chameleon who is not playing', newGame({}, { chameleon: 9 })],
        ['an order that leaves somebody out', newGame({}, { order: [1, 2, 3] })],
        ['a board with holes', newGame({}, { topics: [{ theme: 'X', words: ['a'] }] })],
        ['a result phase without a result', { ...newGame(), phase: 'result' }],
        ['a round without a theme', { ...newGame(), choice: null }],
    ])('refuses %s', (_, raw) => {
        expect(reviveGame(raw)).toBeNull();
    });
});

it('reads its rules from the default settings', () => {
    const defaults = new Map((camaleonManifest.settings ?? []).map((s) => [s.id, s.default]));
    expect(rulesFrom({ choice: (id) => String(defaults.get(id)) })).toEqual({
        clueMode: 'aloud',
        playerPicks: true,
        voteSeconds: 120,
        target: 6,
    });
    expect([...defaults.keys()].sort()).toEqual(Object.values(SETTING).sort());
});
