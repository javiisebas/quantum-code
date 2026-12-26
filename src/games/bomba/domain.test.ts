import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { createSettingsReader } from '../_shared/options/preferences';
import { bombaContent, parseCategory } from './content';
import {
    BOOM_MS,
    createGame,
    Deal,
    DEFAULT_RULES,
    FUSES,
    Game,
    hitsOf,
    inPlay,
    isOver,
    livesOf,
    losersOf,
    nextSeat,
    openerOf,
    passesUntil,
    randomFuse,
    readInput,
    READY_MS,
    reducer,
    reviveGame,
    rollDeal,
    Rules,
    rulesFrom,
    standings,
    tempoOf,
    toPublic,
    vetoersOf,
    vetoesNeeded,
    winnersOf,
} from './domain';
import { loserLine, resultOf } from './look';
import { bombaManifest, SETTING } from './manifest';
import { syllableId, SYLLABLES } from './syllables';

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

const deal = (over: Partial<Deal> = {}): Deal => ({
    nonce: 'n',
    prompt: { kind: 'category', text: 'Frutas' },
    fuseMs: 20_000,
    starter: 1,
    ...over,
});

const ROUNDS: Rules = { ...DEFAULT_RULES, lives: null, rounds: 5 };

const start = (count = 3, rules: Rules = DEFAULT_RULES): Game =>
    reducer(createGame(table(count), rules, deal(), 0), { type: 'begin', now: READY_MS });

const pass = (game: Game, now = 10_000): Game =>
    reducer(game, { type: 'pass', pass: game.pass, now });
const veto = (game: Game, now = 11_000): Game =>
    reducer(game, { type: 'veto', pass: game.pass, now });
const explode = (game: Game): Game => reducer(game, { type: 'explode', now: 30_000 });
const next = (game: Game): Game =>
    reducer(game, { type: 'next', deal: deal({ nonce: `n${game.turn + 1}` }), now: 40_000 });

/** Blow the bomb in the hands of `seat`, wherever it is now, and go on. */
const hit = (game: Game, seat: number): Game => {
    let current = game;
    while (current.holder !== seat) current = pass(current);
    return explode(current);
};

describe('a round', () => {
    it('waits for everybody before lighting the first bomb', () => {
        const game = createGame(table(3), DEFAULT_RULES, deal(), 0);
        expect(game).toMatchObject({ phase: 'ready', explodesAt: null, nextAt: READY_MS });
        expect(start()).toMatchObject({ phase: 'playing', explodesAt: READY_MS + 20_000 });
    });

    it('passes in seat order, all the way round', () => {
        const once = pass(start());
        expect(once).toMatchObject({ holder: 2, passedBy: 1, heldSince: 10_000 });
        expect(pass(pass(once)).holder).toBe(1);
    });

    it('counts a tap once, and never moves the fuse', () => {
        const game = start();
        const once = pass(game);
        expect(reducer(once, { type: 'pass', pass: game.pass, now: 10_001 })).toBe(once);
        expect(once.explodesAt).toBe(game.explodesAt);
    });

    it('hits whoever holds it, and lets them open the next one', () => {
        const boom = hit(start(), 2);
        expect(boom).toMatchObject({ phase: 'boom', holder: 2, victims: [2], explodesAt: null });
        expect(boom.nextAt).toBe(30_000 + BOOM_MS);
        expect(next(boom)).toMatchObject({ phase: 'playing', round: 2, turn: 1, holder: 2 });
    });

    it('ignores a tap that arrives after the bang', () => {
        const boom = explode(start());
        expect(pass(boom)).toBe(boom);
    });
});

describe('«No vale»', () => {
    it('is up to everybody but the one who passed, and takes more than half', () => {
        const game = pass(start(5));
        expect(vetoersOf(game, game.passedBy).map(({ seat }) => seat)).toEqual([2, 3, 4, 5]);
        expect(vetoesNeeded(game, game.passedBy)).toBe(3);
        expect(vetoesNeeded(pass(start(3)), 1)).toBe(2);
        expect(vetoesNeeded(pass(start(12)), 1)).toBe(6);
    });

    it('does not exist without a hand-over, or when it is switched off', () => {
        expect(vetoesNeeded(start(), null)).toBeNull();
        const off = pass(start(4, { ...DEFAULT_RULES, veto: false }));
        expect(vetoesNeeded(off, off.passedBy)).toBeNull();
    });

    it('sends the bomb back without touching the fuse, and only once', () => {
        const passed = pass(start());
        const back = veto(passed);
        expect(back).toMatchObject({ holder: 1, passedBy: null, refused: true });
        expect(back.explodesAt).toBe(passed.explodesAt);
        expect(veto(back)).toBe(back);
        expect(pass(back)).toMatchObject({ holder: 2, refused: false });
    });

    it('is about the last hand-over and no other', () => {
        const first = pass(start());
        const second = pass(first);
        expect(reducer(second, { type: 'veto', pass: first.pass, now: 11_000 })).toBe(second);
    });

    it('moves the hit too when the bomb blew up during the vote', () => {
        const boom = explode(pass(start()));
        expect(boom.victims).toEqual([2]);
        const back = veto(boom, 31_000);
        expect(back).toMatchObject({ phase: 'boom', holder: 1, victims: [1], refused: true });
        expect(back.nextAt).toBe(31_000 + BOOM_MS);
    });

    it('lets whoever is out judge', () => {
        const game = pass(next(hit(start(4, { ...DEFAULT_RULES, lives: 1 }), 1)));
        expect(game.passedBy).toBe(2);
        expect(vetoersOf(game, game.passedBy).map(({ seat }) => seat)).toEqual([1, 3, 4]);
    });
});

describe('played to lives', () => {
    const oneLife: Rules = { ...DEFAULT_RULES, lives: 1 };

    it('goes round whoever is out, and ends with one standing', () => {
        const first = hit(start(3, oneLife), 2);
        expect(livesOf(first, 2)).toBe(0);
        const second = next(first);
        expect(second.holder).toBe(3);
        expect(pass(second).holder).toBe(1);
        const last = hit(second, 3);
        expect(isOver(last)).toBe(true);
        expect(next(last).phase).toBe('final');
    });

    it('ranks by how long each one lasted', () => {
        const end = next(hit(next(hit(start(3, oneLife), 2)), 3));
        const board = standings(end);
        expect(board.map(({ seat, place }) => [seat, place])).toEqual([
            [1, 1],
            [3, 2],
            [2, 3],
        ]);
        expect(winnersOf(board).map(({ seat }) => seat)).toEqual([1]);
        expect(losersOf(board).map(({ seat }) => seat)).toEqual([2]);
        expect(new Set(board.map((line) => resultOf(end, line))).size).toBe(3);
        expect(loserLine(board, end.nonce)).toContain('J2');
    });

    it('always ends, for every table and every number of lives', () => {
        for (const count of [3, 12]) {
            for (const lives of [1, 2, 3]) {
                let game = start(count, { ...DEFAULT_RULES, lives });
                let rounds = 0;
                while (game.phase !== 'final') {
                    game = next(hit(game, inPlay(game)[rounds % inPlay(game).length].seat));
                    rounds += 1;
                    expect(rounds).toBeLessThanOrEqual(count * lives);
                }
                expect(winnersOf(standings(game))).toHaveLength(1);
            }
        }
    });
});

describe('played to rounds', () => {
    it('lasts what it says, and equal hits share the place', () => {
        let game = start(3, ROUNDS);
        for (const seat of [1, 2, 1, 2, 1]) game = next(hit(game, seat));
        expect(game).toMatchObject({ phase: 'final', round: 5 });
        expect(hitsOf(game, 1)).toBe(3);
        expect(standings(game).map(({ seat, place }) => [seat, place])).toEqual([
            [3, 1],
            [2, 2],
            [1, 3],
        ]);
    });

    it('has no loser when everybody did the same', () => {
        const board = standings({ ...start(3, ROUNDS), victims: [1, 2, 3] });
        expect(winnersOf(board)).toHaveLength(3);
        expect(losersOf(board)).toEqual([]);
        expect(loserLine(board, 'n')).toContain('Empate');
    });
});

describe('somebody leaves', () => {
    const skip = (game: Game): Game =>
        reducer(game, { type: 'skip', pass: game.pass, now: 20_000 });

    it('goes round them until they say they are back', () => {
        const game = skip(start(4));
        expect(game).toMatchObject({ holder: 2, passedBy: null, phase: 'playing' });
        expect(passesUntil(game, 4, 1)).toBeNull();
        expect(nextSeat(game, 4)).toBe(2);
        const back = reducer(game, { type: 'back', seat: 1 });
        expect(nextSeat(back, 4)).toBe(1);
        expect(passesUntil(back, 2, 1)).toBe(3);
    });

    it('works before the first bomb too', () => {
        const ready = createGame(table(3), DEFAULT_RULES, deal(), 0);
        expect(skip(ready)).toMatchObject({ phase: 'ready', holder: 2 });
    });

    it('ends the game when only one is left, who wins', () => {
        const game = skip(skip(start(3)));
        expect(game.phase).toBe('final');
        expect(winnersOf(standings(game)).map(({ seat }) => seat)).toEqual([3]);
    });

    it('does not give them the opening, nor let one phone veto alone', () => {
        const game = pass(skip(start(3)));
        expect(openerOf(game, 1)).toBe(2);
        expect(vetoesNeeded(game, game.passedBy)).toBeNull();
    });
});

describe('a rematch', () => {
    it('starts clean but never reuses a turn, a hand-over or a syllable', () => {
        const syllable = deal({ prompt: { kind: 'syllable', text: 'TRA', place: 'start' } });
        const played = hit(
            reducer(createGame(table(3), DEFAULT_RULES, syllable, 0), { type: 'begin', now: 0 }),
            3,
        );
        const again = reducer(played, { type: 'restart', deal: deal({ nonce: 'z' }), now: 50_000 });
        expect(again).toMatchObject({ phase: 'ready', round: 1, victims: [], away: {} });
        expect(again.turn).toBeGreaterThan(played.turn);
        expect(again.pass).toBeGreaterThan(played.pass);
        expect(again.usedSyllables).toEqual(['start:TRA']);
    });
});

describe('what leaves the host', () => {
    it('never includes the fuse, in any phase', () => {
        const secret = deal({ fuseMs: 23_457 });
        const ready = createGame(table(3), DEFAULT_RULES, secret, 1_000);
        const playing = reducer(ready, { type: 'begin', now: 5_000 });
        for (const game of [ready, playing, pass(playing), explode(playing)]) {
            const wire = JSON.stringify(toPublic(game, 1, 0));
            expect(wire).not.toMatch(/fuseMs|explodesAt|23457|28457/);
        }
    });

    it('keeps the prompt back until the bomb is lit', () => {
        expect(toPublic(createGame(table(3), DEFAULT_RULES, deal(), 0), 1, 0).prompt).toBeNull();
        expect(toPublic(start(), 1, 0).prompt).toEqual({ kind: 'category', text: 'Frutas' });
    });

    it('ticks at a pace that changes with the hand-over and is the same everywhere', () => {
        expect(tempoOf('abc', 4)).toBe(tempoOf('abc', 4));
        expect(new Set(Array.from({ length: 30 }, (_, i) => tempoOf('abc', i))).size).toBe(3);
    });
});

describe('what comes from a phone', () => {
    it('is only believed when it is well formed and of this round', () => {
        const good = { nonce: 'n', pass: 2, kind: 'pass' };
        expect(readInput(good, 'n')).toEqual(good);
        expect(readInput(good, 'other')).toBeNull();
        expect(readInput({ ...good, pass: -1 }, 'n')).toBeNull();
        expect(readInput({ ...good, pass: '2' }, 'n')).toBeNull();
        expect(readInput({ ...good, kind: 'explode' }, 'n')).toBeNull();
        expect(readInput(null, 'n')).toBeNull();
    });
});

describe('after a reload', () => {
    const reload = (game: unknown) => reviveGame(JSON.parse(JSON.stringify(game)));

    it('is the same game in every phase, with the same deadline', () => {
        const ready = createGame(table(4), DEFAULT_RULES, deal(), 0);
        const playing = pass(start(4));
        const away = reducer(playing, { type: 'skip', pass: playing.pass, now: 1 });
        const boom = explode(playing);
        const final = next(hit(start(3, { ...ROUNDS, rounds: 1 }), 2));
        for (const game of [ready, playing, away, boom, veto(boom), final]) {
            expect(reload(game)).toEqual(game);
        }
    });

    it('refuses whatever does not add up', () => {
        const game = start();
        expect(reload(null)).toBeNull();
        expect(reload({ ...game, explodesAt: null })).toBeNull();
        expect(reload({ ...game, holder: 9 })).toBeNull();
        expect(reload({ ...game, victims: [9] })).toBeNull();
        expect(reload({ ...game, away: { 9: 1 } })).toBeNull();
        expect(reload({ ...game, rules: { ...game.rules, lives: 0 } })).toBeNull();
        expect(reload({ ...game, prompt: { kind: 'syllable', text: 'TRA' } })).toBeNull();
        expect(reload({ ...explode(game), nextAt: null })).toBeNull();
    });
});

describe('settings', () => {
    const defaults = Object.fromEntries(
        (bombaManifest.settings ?? []).map(({ id, default: value }) => [id, value]),
    );

    it('reads the defaults of the manifest', () => {
        expect(rulesFrom(createSettingsReader(defaults))).toEqual(DEFAULT_RULES);
    });

    it('is played to lives or to rounds, never both', () => {
        const rules = rulesFrom(createSettingsReader({ ...defaults, [SETTING.goal]: 'rounds' }));
        expect(rules).toMatchObject({ lives: null, rounds: 8 });
    });
});

describe('dice', () => {
    const roll = (mode: Rules['mode'], usedSyllables: string[] = []) => {
        let draws = 0;
        const rolled = rollDeal({
            rules: { ...DEFAULT_RULES, mode },
            players: table(3),
            usedSyllables,
            drawCategory: () => {
                draws += 1;
                return 'Frutas';
            },
        });
        return { rolled, draws };
    };

    it('keeps every fuse within its length', () => {
        for (const fuse of ['short', 'normal', 'long'] as const) {
            for (let i = 0; i < 100; i += 1) {
                expect(randomFuse(fuse)).toBeGreaterThanOrEqual(FUSES[fuse][0]);
                expect(randomFuse(fuse)).toBeLessThanOrEqual(FUSES[fuse][1]);
            }
        }
    });

    it('does not spend a category when it wants a syllable', () => {
        expect(roll('syllable')).toMatchObject({ draws: 0 });
        expect(roll('syllable').rolled.prompt.kind).toBe('syllable');
        expect(roll('classic')).toMatchObject({ draws: 1 });
    });

    it('does not repeat a syllable until there are none left', () => {
        const [last, ...others] = SYLLABLES;
        expect(roll('syllable', others.map(syllableId)).rolled.prompt).toEqual({
            kind: 'syllable',
            ...last,
        });
        expect(roll('syllable', SYLLABLES.map(syllableId)).rolled.prompt.kind).toBe('syllable');
    });
});

describe('content', () => {
    const packs = bombaManifest.packs ?? [];
    const cards = Object.values(bombaContent.packs).flat();

    it('has the packs of the manifest, each one enough on its own', () => {
        expect(Object.keys(bombaContent.packs).sort()).toEqual(packs.map(({ id }) => id).sort());
        expect(packs.length).toBeGreaterThanOrEqual(6);
        for (const { id } of packs) {
            expect(bombaContent.packs[id].length).toBeGreaterThanOrEqual(bombaContent.minItems);
        }
    });

    it('has at least 200 categories and no repeats', () => {
        expect(cards.length).toBeGreaterThanOrEqual(200);
        expect(new Set(cards.map(bombaContent.idOf)).size).toBe(cards.length);
    });

    it('takes a category per line of your own', () => {
        expect(parseCategory('  Cosas   del  pueblo ')).toBe('Cosas del pueblo');
        expect(parseCategory('ab')).toBeNull();
        expect(parseCategory('x'.repeat(100))).toBeNull();
    });

    it('has syllables to spare, without repeats', () => {
        expect(SYLLABLES.length).toBeGreaterThanOrEqual(120);
        expect(new Set(SYLLABLES.map(syllableId)).size).toBe(SYLLABLES.length);
    });
});
