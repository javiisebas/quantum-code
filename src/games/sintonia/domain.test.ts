import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import {
    bucketOf,
    canPlayTeams,
    createDealer,
    createGame,
    Deal,
    Game,
    guessersOf,
    median,
    randomTarget,
    randomTeams,
    rankOf,
    readBet,
    readClue,
    readGuess,
    reducer,
    resolveBet,
    scoreGuess,
    soloRounds,
    standings,
    Team,
    teamsAreValid,
} from './domain';
import { SPECTRUMS } from './spectrums';

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

const dealAt = (target: number, nonce = 'n'): Deal => ({
    nonce,
    options: [SPECTRUMS[0], SPECTRUMS[1]],
    target,
});

const TEAMS: Record<number, Team> = { 1: 0, 2: 1, 3: 0, 4: 1 };

const startTeams = (target = 50): Game =>
    reducer(createGame(table(4)), {
        type: 'start',
        mode: 'teams',
        teams: TEAMS,
        deal: dealAt(target),
    });

/** Play the current team turn: the guessing team lands on `dial`, the rivals bet `side`. */
const playTurn = (game: Game, dial: number, side: 'left' | 'right' | null = null): Game => {
    const guessed = reducer(reducer(game, { type: 'clue', card: 0, clue: 'x' }), {
        type: 'closeGuess',
        dials: { [guessersOf(game)[0].seat]: dial },
    });
    return reducer(guessed, { type: 'closeBet', side });
};

describe('scoring', () => {
    it('pays 4/3/2/0 symmetrically, and a border takes the higher band', () => {
        for (const [distance, points] of [
            [0, 4],
            [3, 4],
            [4, 3],
            [9, 3],
            [10, 2],
            [15, 2],
            [16, 0],
        ]) {
            expect(scoreGuess(50, 50 + distance)).toBe(points);
            expect(scoreGuess(50, 50 - distance)).toBe(points);
        }
    });

    it('takes the median, so one wild needle cannot drag the team', () => {
        expect(median([])).toBeNull();
        expect(median([40, 100, 42])).toBe(42);
        expect(median([40, 50])).toBe(45);
    });

    it('needs a majority to stand a bet', () => {
        expect(resolveBet([])).toBeNull();
        expect(resolveBet(['left', 'right'])).toBeNull();
        expect(resolveBet(['left', 'right', 'right'])).toBe('right');
    });
});

describe('solo', () => {
    const start = (count: number, target = 50) =>
        reducer(createGame(table(count)), {
            type: 'start',
            mode: 'solo',
            teams: {},
            deal: dealAt(target),
        });

    it('scores each guesser alone and gives the psychic the rounded average', () => {
        let game = start(4);
        game = reducer(game, { type: 'clue', card: 1, clue: '  hola  ' });
        expect(game.clue).toBe('hola');
        expect(game.spectrum).toBe(SPECTRUMS[1]);
        // Seat 4 never answered: it scores nothing, but still weighs on the clue.
        game = reducer(game, { type: 'closeGuess', dials: { 2: 50, 3: 58 } });
        expect(game.phase).toBe('reveal');
        expect(game.scores).toEqual({ 1: 2, 2: 4, 3: 3, 4: 0 });
    });

    it('gives everyone the same number of turns as psychic', () => {
        for (const count of [3, 4, 5, 10]) {
            let game = start(count);
            const turns: Record<number, number> = {};
            while (game.phase !== 'final') {
                turns[game.psychic.seat] = (turns[game.psychic.seat] ?? 0) + 1;
                game = reducer(game, { type: 'clue', card: 0, clue: '' });
                game = reducer(game, { type: 'closeGuess', dials: {} });
                game = reducer(game, { type: 'next', deal: dealAt(50) });
            }
            expect(game.round).toBe(soloRounds(count));
            expect(new Set(Object.values(turns)).size).toBe(1);
            expect(Object.keys(turns)).toHaveLength(count);
        }
    });
});

describe('teams', () => {
    it('starts 0–1 and only the psychic’s teammates guess', () => {
        const game = startTeams();
        expect(game.scores).toEqual({ 0: 0, 1: 1 });
        expect(game.psychic.seat).toBe(1);
        expect(guessersOf(game).map((player) => player.seat)).toEqual([3]);
    });

    it('pays the rivals one point for the right side, and nothing on a bullseye', () => {
        expect(playTurn(startTeams(50), 60, 'left').result?.gained).toEqual({ 0: 2, 1: 1 });
        expect(playTurn(startTeams(50), 60, 'right').result?.gained).toEqual({ 0: 2, 1: 0 });
        expect(playTurn(startTeams(50), 60, null).result?.gained).toEqual({ 0: 2, 1: 0 });
        expect(playTurn(startTeams(50), 52, 'left').result?.gained).toEqual({ 0: 4, 1: 0 });
    });

    it('alternates teams and rotates the psychic inside each one', () => {
        let game = startTeams();
        const psychics: number[] = [];
        for (let i = 0; i < 4; i++) {
            psychics.push(game.psychic.seat);
            game = reducer(playTurn(game, 0), { type: 'next', deal: dealAt(50) });
        }
        expect(psychics).toEqual([1, 2, 3, 4]);
    });

    it('replays the same team when it hits the bullseye and is still behind', () => {
        const behind = { ...startTeams(), scores: { 0: 1, 1: 8 } };
        const played = playTurn(behind, 50);
        expect(played.result?.comeback).toBe(true);
        const next = reducer(played, { type: 'next', deal: dealAt(50) });
        expect(next.activeTeam).toBe(0);
        expect(next.psychic.seat).toBe(3);
        // Level or ahead: the turn passes as usual.
        expect(playTurn({ ...startTeams(), scores: { 0: 4, 1: 8 } }, 50).result?.comeback).toBe(
            false,
        );
    });

    it('ends on ten', () => {
        const played = playTurn({ ...startTeams(), scores: { 0: 7, 1: 5 } }, 58);
        expect(reducer(played, { type: 'next', deal: dealAt(50) }).phase).toBe('final');
    });

    it('settles a tie at ten with one turn each, as many times as it takes', () => {
        const next = (game: Game) => reducer(game, { type: 'next', deal: dealAt(50) });
        // 7 + 3 = 10, and the rivals reach 10 with their bet.
        let game = next(playTurn({ ...startTeams(), scores: { 0: 7, 1: 9 } }, 58, 'left'));
        expect(game).toMatchObject({ phase: 'clue', activeTeam: 1, suddenDeath: 2 });
        // Being ahead after half a pair is not winning yet.
        game = next(playTurn(game, 50));
        expect(game).toMatchObject({ phase: 'clue', activeTeam: 0, suddenDeath: 1 });
        game = next(playTurn(game, 50));
        expect(game).toMatchObject({ phase: 'clue', suddenDeath: 2 });
        game = next(playTurn(game, 50));
        game = next(playTurn(game, 0));
        expect(game.phase).toBe('final');
    });

    it('skips a stuck psychic without passing the turn to the rivals', () => {
        const game = reducer(startTeams(), { type: 'skip', deal: dealAt(50, 'm') });
        expect(game).toMatchObject({ phase: 'clue', activeTeam: 0, round: 1, turn: 2 });
        expect(game.psychic.seat).toBe(3);
    });

    it('needs two players a side', () => {
        expect(canPlayTeams(3)).toBe(false);
        expect(teamsAreValid(table(4), TEAMS)).toBe(true);
        expect(teamsAreValid(table(4), { ...TEAMS, 2: 0 })).toBe(false);
        for (let count = 4; count <= 10; count++) {
            expect(teamsAreValid(table(count), randomTeams(table(count)))).toBe(true);
        }
    });
});

describe('phases', () => {
    it('ignores actions that arrive out of phase', () => {
        const game = startTeams();
        expect(reducer(game, { type: 'closeBet', side: 'left' })).toBe(game);
        expect(reducer(game, { type: 'next', deal: dealAt(1) })).toBe(game);
    });

    it('never reuses an input bucket, not even across rematches', () => {
        const first = startTeams();
        const again = reducer(reducer(first, { type: 'restart' }), {
            type: 'start',
            mode: 'solo',
            teams: {},
            deal: dealAt(50),
        });
        expect(again.turn).toBeGreaterThan(first.turn);
        const buckets = [1, 2, 3].flatMap((turn) =>
            (['clue', 'guess', 'bet'] as const).map((phase) => bucketOf(turn, phase)),
        );
        expect(new Set(buckets).size).toBe(buckets.length);
        expect(Math.min(...buckets)).toBeGreaterThan(0); // 0 is the roster
    });
});

describe('phone input', () => {
    it('believes only well-formed input from this very turn', () => {
        expect(readClue({ nonce: 'a', card: 1, clue: 'x' }, 'a')).toEqual({
            nonce: 'a',
            card: 1,
            clue: 'x',
        });
        expect(readClue({ nonce: 'a', card: 1, clue: 'x' }, 'b')).toBeNull();
        expect(readClue({ nonce: 'a', card: 2, clue: 'x' }, 'a')).toBeNull();
        expect(readGuess({ nonce: 'a', dial: 101 }, 'a')).toBeNull();
        expect(readGuess({ nonce: 'a', dial: 40.4 }, 'a')).toEqual({
            nonce: 'a',
            dial: 40,
            locked: false,
        });
        expect(readBet({ nonce: 'a', side: 'up' }, 'a')).toBeNull();
        expect(readBet(undefined, 'a')).toBeNull();
    });
});

describe('standings', () => {
    it('ranks high to low and shares the place on a tie', () => {
        const board = standings({ mode: 'solo', players: table(3), scores: { 1: 5, 2: 5, 3: 9 } });
        expect(board.map((line) => line.id)).toEqual([3, 1, 2]);
        expect(rankOf(board, 1)).toBe(2);
        expect(rankOf(board, 2)).toBe(2);
        expect(rankOf(board, 99)).toBe(0);
    });
});

describe('the deck', () => {
    it('has no repeated card and no empty pole', () => {
        const keys = SPECTRUMS.map((card) => `${card.left}|${card.right}`);
        expect(new Set(keys).size).toBe(SPECTRUMS.length);
        expect(SPECTRUMS.every((card) => card.left.trim() && card.right.trim())).toBe(true);
    });

    it('deals without repeating until it runs out', () => {
        const deal = createDealer();
        const seen = Array.from({ length: Math.floor(SPECTRUMS.length / 2) }, deal).flatMap(
            (turn) => turn.options,
        );
        expect(new Set(seen).size).toBe(seen.length);
    });

    it('always leaves the whole bullseye on the dial', () => {
        for (let i = 0; i < 500; i++) {
            const target = randomTarget();
            expect(target).toBeGreaterThanOrEqual(3);
            expect(target).toBeLessThanOrEqual(97);
        }
    });
});
