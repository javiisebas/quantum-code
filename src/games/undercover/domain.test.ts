import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { undercoverContent } from './content';
import {
    Action,
    aliveIn,
    createGame,
    Deal,
    DEFAULT_RULES,
    Game,
    MAX_WORD_LENGTH,
    nonceOf,
    planInfiltrators,
    publicView,
    readDone,
    readGuess,
    readSeen,
    readVote,
    reducer,
    reviveGame,
    Role,
    rollDeal,
    rollOrder,
    Rules,
    rulesFrom,
    sameWord,
    seatsOf,
    secretFor,
    standings,
    type WordPair,
} from './domain';
import { AUTO, SETTING, undercoverManifest } from './manifest';

const PAIR: WordPair = ['Gato', 'Tigre'];
const sizes = Array.from(
    { length: undercoverManifest.maxPlayers - undercoverManifest.minPlayers + 1 },
    (_, i) => undercoverManifest.minPlayers + i,
);

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

/** Seats 1, 2, 3… get the given roles. */
const start = (roles: Role[], rules: Partial<Rules> = {}): Game => {
    const players = table(roles.length);
    const deal: Deal = {
        id: 'mano',
        civilian: 'Gato',
        impostor: 'Tigre',
        roles: Object.fromEntries(roles.map((role, i) => [i + 1, role])),
    };
    return createGame(players, { ...DEFAULT_RULES, ...rules }, deal, seatsOf({ players }));
};

const play = (game: Game, ...actions: Action[]): Game => actions.reduce(reducer, game);

const toVote = (game: Game): Game =>
    play(
        game.phase === 'deal' ? play(game, { type: 'begin' }) : game,
        ...game.order.map((seat): Action => ({ type: 'spoke', seat })),
    );

const ballot = (game: Game, votes: Record<number, number>): Game =>
    play(game, { type: 'closeVote', nonce: nonceOf(game), votes });

/** Everybody else votes `seat` out. */
const expel = (game: Game, seat: number): Game => {
    const vote = toVote(game);
    const others = aliveIn(vote).filter((voter) => voter !== seat);
    return ballot(vote, Object.fromEntries(others.map((voter) => [voter, seat])));
};

const next = (game: Game): Game => play(game, { type: 'next', order: aliveIn(game) });

const view = (game: Game, votes: Record<number, number> = {}) =>
    publicView(game, { channel: 7, seen: [], votes });

const FIVE: Role[] = ['civilian', 'civilian', 'civilian', 'impostor', 'white'];

describe('rules', () => {
    it('come from the settings', () => {
        const settings = (impostors: string, on: boolean) => ({
            choice: (id: string) => (id === SETTING.impostors ? impostors : ''),
            flag: () => on,
        });
        expect(rulesFrom(settings(AUTO, false))).toEqual(DEFAULT_RULES);
        expect(rulesFrom(settings('2', true))).toEqual({
            impostors: 2,
            mrWhite: true,
            openVote: true,
        });
    });

    it.each([
        [3, 1],
        [6, 1],
        [7, 2],
        [12, 2],
    ])('pick the automatic number for %i players', (count, impostors) => {
        expect(planInfiltrators(count, DEFAULT_RULES)).toEqual({ impostors, mrWhite: false });
    });

    it('keep the civilians in the majority whatever the host asks for', () => {
        for (const count of sizes) {
            for (const impostors of [null, 1, 2, 3]) {
                for (const mrWhite of [false, true]) {
                    const plan = planInfiltrators(count, { impostors, mrWhite });
                    const infiltrators = plan.impostors + (plan.mrWhite ? 1 : 0);
                    expect(plan.impostors).toBeGreaterThanOrEqual(1);
                    expect(count - infiltrators).toBeGreaterThan(infiltrators);
                }
            }
        }
    });

    it('honour the number asked for when the table allows it', () => {
        const asked = (count: number, impostors: number) =>
            planInfiltrators(count, { impostors, mrWhite: false }).impostors;
        expect(asked(7, 3)).toBe(3);
        expect(asked(5, 3)).toBe(2);
        expect(asked(12, 1)).toBe(1);
    });

    it('only seat a Mr. White from five players up', () => {
        const rules = { impostors: null, mrWhite: true };
        expect(planInfiltrators(4, rules).mrWhite).toBe(false);
        expect(planInfiltrators(5, rules).mrWhite).toBe(true);
    });
});

describe('the deal', () => {
    it.each(sizes)('gives every one of %i players a role, as planned', (count) => {
        const rules: Rules = { ...DEFAULT_RULES, mrWhite: true };
        for (let run = 0; run < 50; run++) {
            const { roles, civilian, impostor } = rollDeal(table(count), PAIR, rules);
            const plan = planInfiltrators(count, rules);
            const dealt = Object.values(roles);
            expect(Object.keys(roles).map(Number)).toEqual(seatsOf({ players: table(count) }));
            expect(dealt.filter((role) => role === 'impostor')).toHaveLength(plan.impostors);
            expect(dealt.filter((role) => role === 'white')).toHaveLength(plan.mrWhite ? 1 : 0);
            expect([civilian, impostor].sort()).toEqual([...PAIR].sort());
        }
    });

    it('gives the civilians either side of the pair, and moves the impostor around', () => {
        const civilianWords = new Set<string>();
        const impostors = new Set<string>();
        for (let run = 0; run < 300; run++) {
            const { roles, civilian } = rollDeal(table(4), PAIR, DEFAULT_RULES);
            civilianWords.add(civilian);
            for (const [seat, role] of Object.entries(roles)) {
                if (role === 'impostor') impostors.add(seat);
            }
        }
        expect(civilianWords.size).toBe(2);
        expect(impostors.size).toBe(4);
    });

    it('never lets Mr. White speak first, and moves everybody else around', () => {
        const { roles } = start(FIVE).deal;
        const first = new Set<number>();
        for (let run = 0; run < 300; run++) {
            const order = rollOrder([1, 2, 3, 4, 5], roles);
            expect([...order].sort()).toEqual([1, 2, 3, 4, 5]);
            first.add(order[0]);
        }
        expect([...first].sort()).toEqual([1, 2, 3, 4]);
    });
});

describe('a round', () => {
    it('goes through the speakers in order and then votes', () => {
        const talking = play(start(['civilian', 'civilian', 'impostor']), { type: 'begin' });
        expect(talking.phase).toBe('describe');
        // Out of turn: a late tap from someone who was skipped.
        expect(play(talking, { type: 'spoke', seat: 2 })).toBe(talking);
        const second = play(talking, { type: 'spoke', seat: 1 });
        expect(second.turn).toBe(1);
        expect(nonceOf(second)).not.toBe(nonceOf(talking));
        const vote = play(second, { type: 'spoke', seat: 2 }, { type: 'spoke', seat: 3 });
        expect(vote).toMatchObject({ phase: 'vote', candidates: [1, 2, 3], runoff: false });
    });

    it('votes a tie again among the tied, and then lets everybody stay', () => {
        const vote = toVote(start(['civilian', 'civilian', 'civilian', 'impostor']));
        const tied = { 1: 4, 2: 4, 3: 1, 4: 1 };
        const runoff = ballot(vote, tied);
        expect(runoff).toMatchObject({ phase: 'vote', runoff: true, candidates: [1, 4] });
        // The first ballot arriving twice must not settle the second.
        expect(play(runoff, { type: 'closeVote', nonce: nonceOf(vote), votes: tied })).toBe(runoff);

        const nobody = ballot(runoff, tied);
        expect(nobody).toMatchObject({ phase: 'reveal', accused: null, out: [] });
        expect(next(nobody)).toMatchObject({ phase: 'describe', round: 2, turn: 0, runoff: false });
        expect(ballot(runoff, { ...tied, 3: 4 })).toMatchObject({ accused: 4, out: [4] });
    });

    it('goes on without whoever is out', () => {
        const second = next(expel(start([...FIVE, 'civilian', 'civilian']), 1));
        expect(second).toMatchObject({ phase: 'describe', round: 2, order: [2, 3, 4, 5, 6, 7] });
        expect(toVote(second).candidates).toEqual([2, 3, 4, 5, 6, 7]);
    });
});

describe('the end of a hand', () => {
    it('is for the civilians when no infiltrator is left', () => {
        const reveal = expel(start(['civilian', 'civilian', 'impostor']), 3);
        expect(view(reveal).over).toBe(true);
        expect(next(reveal)).toMatchObject({
            phase: 'end',
            winner: 'civilians',
            gained: { 1: 2, 2: 2 },
            scores: { 1: 2, 2: 2, 3: 0 },
        });
    });

    it('is for the impostors when they are as many as the civilians, whoever fell', () => {
        const first = expel(start(['civilian', 'civilian', 'civilian', 'impostor', 'impostor']), 5);
        expect(view(first).over).toBe(false);
        const third = next(expel(next(first), 1));
        expect(third).toMatchObject({ phase: 'describe', round: 3 });
        const end = next(expel(third, 2));
        expect(end).toMatchObject({ phase: 'end', winner: 'impostors' });
        expect(end.gained).toEqual({ 4: 4, 5: 4 });
    });

    it('pays Mr. White too when he is still sitting there', () => {
        const end = next(expel(start([...FIVE]), 1));
        expect(end.winner).toBe('impostors');
        expect(end.gained).toEqual({ 4: 4, 5: 5 });
    });

    it('is for Mr. White alone when he outlives the impostors', () => {
        const alone = next(expel(next(expel(start(FIVE), 4)), 1));
        const end = next(expel(alone, 2));
        expect(end).toMatchObject({ winner: 'white', guess: null });
        expect(end.gained).toEqual({ 5: 5 });
    });

    it('gives Mr. White a guess on his way out', () => {
        const guessing = expel(start(FIVE), 5);
        expect(guessing.phase).toBe('guess');
        const hit = play(guessing, { type: 'guess', text: ' los gatos ' });
        expect(hit).toMatchObject({ phase: 'verdict', guess: { text: 'los gatos', hit: true } });
        expect(next(hit)).toMatchObject({ phase: 'end', winner: 'white', gained: { 5: 5 } });

        const miss = play(guessing, { type: 'guess', text: 'minino' });
        expect(next(miss)).toMatchObject({ phase: 'describe', round: 2, guess: null });
        expect(next(play(miss, { type: 'overrule' }))).toMatchObject({ winner: 'white' });
        expect(next(play(guessing, { type: 'guess', text: '' })).phase).toBe('describe');
    });

    it('keeps the score for the next word', () => {
        const end = next(expel(start(['civilian', 'civilian', 'impostor']), 3));
        const deal: Deal = {
            ...end.deal,
            id: 'otra',
            roles: { 1: 'impostor', 2: 'civilian', 3: 'civilian' },
        };
        const again = play(end, { type: 'deal', deal, order: [3, 2, 1] });
        expect(again).toMatchObject({ phase: 'deal', hand: 2, round: 1, out: [], winner: null });
        const second = next(expel(again, 1));
        expect(standings(second).map(({ seat, score }) => [seat, score])).toEqual([
            [2, 4],
            [1, 2],
            [3, 2],
        ]);
    });
});

describe('secrets', () => {
    it('tell an impostor exactly what they tell a civilian', () => {
        const game = start(FIVE);
        expect(secretFor(game, 1)).toEqual({ deal: 'mano', word: 'Gato', truth: null });
        expect(secretFor(game, 4)).toEqual({ deal: 'mano', word: 'Tigre', truth: null });
        expect(secretFor(game, 5)).toEqual({ deal: 'mano', word: null, truth: null });
    });

    it('open up for whoever is out, but for Mr. White only after his guess', () => {
        const out = expel(start(FIVE), 1);
        expect(secretFor(out, 1).truth).toMatchObject({ civilian: 'Gato', impostor: 'Tigre' });
        expect(secretFor(out, 2).truth).toBeNull();

        const guessing = expel(start(FIVE), 5);
        const verdict = play(guessing, { type: 'guess', text: 'perro' });
        expect(secretFor(guessing, 5).truth).toBeNull();
        expect(secretFor(verdict, 5).truth).toBeNull();
        expect(secretFor(next(verdict), 5).truth).not.toBeNull();
    });

    it('never reach the public state before the end', () => {
        const game = start(FIVE);
        const guessing = expel(game, 5);
        const verdict = play(guessing, { type: 'guess', text: 'perro' });
        for (const step of [game, toVote(game), expel(game, 1), guessing, verdict, next(verdict)]) {
            const shown = JSON.stringify(view(step));
            expect(shown).not.toMatch(/Gato|Tigre/);
            expect(view(step).out.map(({ seat }) => seat)).toEqual(step.out);
            expect(shown.match(/"role"/g) ?? []).toHaveLength(step.out.length);
        }
        const end = next(play(guessing, { type: 'guess', text: 'gato' }));
        expect(view(end).ending?.truth).toMatchObject({
            civilian: 'Gato',
            roles: { 4: 'impostor' },
        });
    });

    it('include the ballot, unless the vote is open', () => {
        const votes = { 1: 4, 2: 4 };
        const secret = toVote(start(FIVE));
        const during = view(secret, votes);
        expect([during.votes, during.counts, during.ready]).toEqual([{}, {}, [1, 2]]);
        const after = view(ballot(secret, votes));
        expect([after.votes, after.counts]).toEqual([{}, { 4: 2 }]);
        const open = toVote(start(FIVE, { openVote: true }));
        expect(view(open, votes)).toMatchObject({ votes, ready: [1, 2] });
        expect(view(ballot(open, votes)).votes).toEqual(votes);
    });
});

describe('what phones send', () => {
    const ballotOf = { voter: 1, candidates: [1, 2, 3] };

    it('is read when it is for this moment', () => {
        expect(readSeen({ nonce: 'n', seen: true }, 'n')).toBe(true);
        expect(readDone({ nonce: 'n', done: true }, 'n')).toBe(true);
        expect(readVote({ nonce: 'n', vote: 2 }, 'n', ballotOf)).toBe(2);
        expect(readGuess({ nonce: 'n', guess: ' gato ' }, 'n')).toBe('gato');
        expect(readGuess({ nonce: 'n', guess: 'a'.repeat(500) }, 'n')).toHaveLength(
            MAX_WORD_LENGTH,
        );
    });

    it.each([
        ['nothing', undefined],
        ['text', 'hola'],
        ['an old nonce', { nonce: 'x', seen: true, done: true, vote: 2, guess: 'gato' }],
        ['the wrong types', { nonce: 'n', seen: 1, done: 'sí', vote: '2', guess: 4 }],
        ['a vote for yourself and a blank guess', { nonce: 'n', vote: 1, guess: '  ' }],
        ['a vote for someone who is not up', { nonce: 'n', vote: 9 }],
    ])('is ignored when it is %s', (_, value) => {
        expect(readSeen(value, 'n')).toBe(false);
        expect(readDone(value, 'n')).toBe(false);
        expect(readVote(value, 'n', ballotOf)).toBeNull();
        expect(readGuess(value, 'n')).toBeNull();
    });
});

describe('sameWord', () => {
    it.each([
        ['CAFÉ', 'café'],
        ['cafe', 'Café'],
        ['coches', 'Coche'],
        ['Flores', 'flor'],
        ['luz', 'Luces'],
        ['la guitarra', 'Guitarra'],
        ['tortillas de patata', 'Tortilla de patatas'],
        ['  reyes   magos ', 'Reyes Magos'],
    ])('takes %j for %j', (guess, word) => {
        expect(sameWord(guess, word)).toBe(true);
    });

    it.each([
        ['', 'Gato'],
        ['¿?', 'Gato'],
        ['tigre', 'Gato'],
        ['tortilla', 'Tortilla de patatas'],
    ])('does not take %j for %j', (guess, word) => {
        expect(sameWord(guess, word)).toBe(false);
    });

    it('can always tell the two words of a pair apart', () => {
        for (const [a, b] of Object.values(undercoverContent.packs).flat()) {
            expect([a, b, sameWord(a, b)]).toEqual([a, b, false]);
        }
    });
});

describe('reviveGame', () => {
    const game = start(FIVE, { openVote: true });
    const guessing = expel(game, 5);
    const verdict = play(guessing, { type: 'guess', text: 'gato' });
    const stages = [
        game,
        play(game, { type: 'begin' }),
        toVote(game),
        ballot(toVote(game), { 1: 2, 2: 1 }),
        expel(game, 1),
        guessing,
        verdict,
        next(expel(game, 2)),
        next(verdict),
    ];

    it('picks up any moment of the game exactly where it was', () => {
        for (const stage of stages) {
            expect(reviveGame(JSON.parse(JSON.stringify(stage)))).toEqual(stage);
        }
    });

    it.each([
        ['nothing', null],
        ['no players', { ...game, players: [] }],
        ['an unknown phase', { ...game, phase: 'setup' }],
        ['a seat without a role', { ...game, deal: { ...game.deal, roles: { 1: 'civilian' } } }],
        ['a blank word', { ...game, deal: { ...game.deal, civilian: '' } }],
        ['a speaker who is not at the table', { ...game, order: [1, 2, 9] }],
        ['nobody to speak', { ...game, order: [] }],
        ['a vote without candidates', { ...toVote(game), candidates: [] }],
        ['a guess by nobody', { ...guessing, accused: null }],
        ['a verdict on nothing', { ...verdict, guess: null }],
        ['an end without a winner', { ...next(verdict), winner: null }],
    ])('refuses %s', (_, raw) => {
        expect(reviveGame(raw)).toBeNull();
    });
});
