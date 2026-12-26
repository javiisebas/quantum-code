import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { parseSpectrum, sintoniaContent } from './content';
import {
    canPlayTeams,
    createGame,
    Deal,
    DEFAULT_RULES,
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
    reviveGame,
    rollDeal,
    Rules,
    rulesFrom,
    scoreGuess,
    soloRounds,
    standings,
    stepOf,
    Team,
    teamsAreValid,
} from './domain';
import { SETTING, sintoniaManifest } from './manifest';

const SPECTRUMS = Object.values(sintoniaContent.packs).flat();

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

const dealAt = (target: number, nonce = 'n'): Deal => ({
    nonce,
    options: [SPECTRUMS[0], SPECTRUMS[1]],
    target,
});

const TEAMS: Record<number, Team> = { 1: 0, 2: 1, 3: 0, 4: 1 };

const startTeams = (target = 50, rules: Rules = DEFAULT_RULES): Game =>
    reducer(createGame(table(4), rules), {
        type: 'start',
        mode: 'teams',
        teams: TEAMS,
        deal: dealAt(target),
    });

/** Play the current team turn: the guessing team lands on `dial`, the rivals bet `side`. */
const playTurn = (game: Game, dial: number, side: 'left' | 'right' | null = null): Game => {
    const guessed = reducer(reducer(game, { type: 'clue', card: 0, clue: 'x', now: 0 }), {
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
    const start = (count: number, target = 50, rules: Rules = DEFAULT_RULES) =>
        reducer(createGame(table(count), rules), {
            type: 'start',
            mode: 'solo',
            teams: {},
            deal: dealAt(target),
        });

    it('scores each guesser alone and gives the psychic the rounded average', () => {
        let game = start(4);
        game = reducer(game, { type: 'clue', card: 1, clue: '  hola  ', now: 0 });
        expect(game.clue).toBe('hola');
        expect(game.spectrum).toBe(SPECTRUMS[1]);
        // Seat 4 never answered: it scores nothing, but still weighs on the clue.
        game = reducer(game, { type: 'closeGuess', dials: { 2: 50, 3: 58 } });
        expect(game.phase).toBe('reveal');
        expect(game.scores).toEqual({ 1: 2, 2: 4, 3: 3, 4: 0 });
    });

    it('gives everyone the same number of turns as psychic', () => {
        for (const [count, perPlayer] of [
            [3, null],
            [4, null],
            [5, null],
            [10, null],
            [3, 1],
            [5, 3],
        ] as const) {
            let game = start(count, 50, { ...DEFAULT_RULES, roundsPerPlayer: perPlayer });
            const turns: Record<number, number> = {};
            while (game.phase !== 'final') {
                turns[game.psychic.seat] = (turns[game.psychic.seat] ?? 0) + 1;
                game = reducer(game, { type: 'clue', card: 0, clue: '', now: 0 });
                game = reducer(game, { type: 'closeGuess', dials: {} });
                game = reducer(game, { type: 'next', deal: dealAt(50) });
            }
            expect(game.round).toBe(soloRounds(count, perPlayer));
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

    it('ends on whatever score the table chose', () => {
        const next = (winningScore: number) =>
            reducer(
                playTurn(
                    {
                        ...startTeams(50, { ...DEFAULT_RULES, winningScore }),
                        scores: { 0: 2, 1: 1 },
                    },
                    58,
                ),
                { type: 'next', deal: dealAt(50) },
            ).phase;
        expect(next(5)).toBe('final');
        expect(next(15)).toBe('clue');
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

    it('skips a turn nobody is left to aim in, without scoring it', () => {
        const start = startTeams();
        const guessing = reducer(start, { type: 'clue', card: 0, clue: 'x', now: 0 });
        const game = reducer(guessing, { type: 'skip', deal: dealAt(50, 'm') });
        expect(game).toMatchObject({
            phase: 'clue',
            activeTeam: 0,
            round: 1,
            turn: 2,
            clue: '',
            spectrum: null,
            guessEndsAt: null,
            scores: start.scores,
        });
        expect(game.psychic.seat).toBe(3);
    });

    it('does not skip once there is a needle to bet on', () => {
        const guessing = reducer(startTeams(), { type: 'clue', card: 0, clue: 'x', now: 0 });
        const betting = reducer(guessing, { type: 'closeGuess', dials: { 3: 40 } });
        expect(reducer(betting, { type: 'skip', deal: dealAt(50, 'm') })).toBe(betting);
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

    it('never reuses a step, not even across rematches', () => {
        const first = startTeams();
        const again = reducer(reducer(first, { type: 'restart' }), {
            type: 'start',
            mode: 'solo',
            teams: {},
            deal: dealAt(50),
        });
        expect(again.turn).toBeGreaterThan(first.turn);
        const buckets = [1, 2, 3].flatMap((turn) =>
            (['clue', 'guess', 'bet'] as const).map((phase) => stepOf(turn, phase)),
        );
        expect(new Set(buckets).size).toBe(buckets.length);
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

describe('rules', () => {
    const choices = (values: Record<string, string>) => ({ choice: (id: string) => values[id] });

    it('reads the settings, with auto and off as their own values', () => {
        const defaults = Object.fromEntries(
            (sintoniaManifest.settings ?? []).map((setting) => [
                setting.id,
                String(setting.default),
            ]),
        );
        expect(rulesFrom(choices(defaults))).toEqual(DEFAULT_RULES);
        expect(
            rulesFrom(
                choices({
                    [SETTING.winningScore]: '15',
                    [SETTING.soloRounds]: '3',
                    [SETTING.guessTimer]: '60',
                }),
            ),
        ).toEqual({ winningScore: 15, roundsPerPlayer: 3, guessSeconds: 60 });
    });

    it('gives a deadline only when there is a limit, and a new turn drops it', () => {
        const clue = { type: 'clue', card: 0, clue: 'x', now: 1_000 } as const;
        expect(reducer(startTeams(), clue).guessEndsAt).toBeNull();
        const timed = reducer(startTeams(50, { ...DEFAULT_RULES, guessSeconds: 30 }), clue);
        expect(timed.guessEndsAt).toBe(31_000);
        const next = reducer(
            reducer(reducer(timed, { type: 'closeGuess', dials: {} }), {
                type: 'closeBet',
                side: null,
            }),
            { type: 'next', deal: dealAt(50) },
        );
        expect(next.guessEndsAt).toBeNull();
    });
});

describe('reviveGame', () => {
    const stored = (game: Game): unknown => JSON.parse(JSON.stringify(game));

    it('brings back every phase of a game exactly as it was', () => {
        const clue = startTeams();
        const guess = reducer(clue, { type: 'clue', card: 0, clue: 'x', now: 5 });
        const bet = reducer(guess, { type: 'closeGuess', dials: { 3: 40 } });
        const reveal = reducer(bet, { type: 'closeBet', side: 'right' });
        const final = { ...reveal, phase: 'final' as const };
        for (const game of [createGame(table(3)), clue, guess, bet, reveal, final]) {
            expect(reviveGame(stored(game))).toEqual(game);
        }
    });

    it('trusts nothing that does not add up', () => {
        const guess = reducer(startTeams(), { type: 'clue', card: 0, clue: 'x', now: 0 });
        for (const broken of [
            null,
            'x',
            {},
            { ...guess, phase: 'nope' },
            { ...guess, phase: 'reveal' },
            { ...guess, deal: null },
            { ...guess, deal: { ...guess.deal, target: 400 } },
            { ...guess, spectrum: { left: 'a' } },
            { ...guess, players: [] },
            { ...guess, psychic: { seat: 99, name: 'X' } },
            { ...guess, teams: { 1: 0 } },
            { ...guess, teamTurns: [1] },
            { ...guess, scores: { 0: 'x' } },
            { ...guess, rules: { ...guess.rules, winningScore: 0 } },
            { ...guess, mode: 'solo', phase: 'bet' },
        ]) {
            expect(reviveGame(broken)).toBeNull();
        }
    });
});

describe('the deck', () => {
    it('has a pack for each one the manifest offers', () => {
        expect(Object.keys(sintoniaContent.packs)).toEqual(
            (sintoniaManifest.packs ?? []).map((pack) => pack.id),
        );
    });

    it('has 200 cards or more, none repeated and all readable as a line', () => {
        const poles = SPECTRUMS.flatMap(({ left, right }) => [left, right]);
        expect(SPECTRUMS.length).toBeGreaterThanOrEqual(200);
        expect(new Set(poles.map((pole) => pole.toLowerCase())).size).toBe(poles.length);
        for (const card of SPECTRUMS) {
            expect(parseSpectrum(`${card.left} / ${card.right}`)).toEqual(card);
        }
    });

    it('starts with a pack that is a game on its own', () => {
        const [first] = Object.values(sintoniaContent.packs);
        expect(first.length).toBeGreaterThanOrEqual(sintoniaContent.minItems);
    });

    it('takes the host’s own cards, and only whole ones', () => {
        expect(parseSpectrum('frío / caliente')).toEqual({ left: 'frío', right: 'caliente' });
        for (const line of ['frío', 'frío /', '/ caliente', 'a / b / c', 'Igual / igual']) {
            expect(parseSpectrum(line)).toBeNull();
        }
        expect(parseSpectrum(`${'x'.repeat(41)} / corto`)).toBeNull();
    });
});

describe('the dice', () => {
    it('deals the two cards it is given', () => {
        const deal = rollDeal(SPECTRUMS.slice(0, 2));
        expect(deal.options).toEqual(SPECTRUMS.slice(0, 2));
        expect(deal.nonce).not.toBe('');
    });

    it('always leaves the whole bullseye on the dial', () => {
        for (let i = 0; i < 500; i++) {
            const target = randomTarget();
            expect(target).toBeGreaterThanOrEqual(3);
            expect(target).toBeLessThanOrEqual(97);
        }
    });
});
