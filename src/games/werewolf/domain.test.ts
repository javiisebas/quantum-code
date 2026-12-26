import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import {
    type Answers,
    afterNews,
    BLANK,
    canRestart,
    castOf,
    type Cause,
    chapterOf,
    collect,
    compose,
    countVotes,
    type Couple,
    createGame,
    dayOf,
    type Game,
    isSettled,
    leadsToNight,
    NO_ANSWERS,
    nonceOf,
    type Outcome,
    potionsOf,
    reducer,
    resolveNight,
    reviveGame,
    rollDeal,
    type Rules,
    rulesFrom,
    SPECIAL_FROM,
    taskOf,
    type Winner,
    winnerOf,
    winningSeats,
    wolfCount,
} from './domain';
import { AUTO, SETTING, werewolfManifest } from './manifest';
import type { Role } from './roles';

const RULES: Rules = {
    wolves: null,
    specials: { vidente: true, bruja: true, cazador: true, cupido: true },
    debateSeconds: 180,
    calmStart: false,
    runoff: true,
    reveal: true,
};

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

/** Seats 1 and 2 wolves, 3 seer, 4 witch, 5 hunter, 6 Cupid, 7 and 8 villagers. */
const ROLES: Role[] = [
    'lobo',
    'lobo',
    'vidente',
    'bruja',
    'cazador',
    'cupido',
    'aldeano',
    'aldeano',
];
const [WOLF, WOLF_2, SEER, WITCH, HUNTER, CUPID, ANA, LUIS] = [1, 2, 3, 4, 5, 6, 7, 8];

const newGame = (rules: Partial<Rules> = {}, roles: Role[] = ROLES): Game =>
    createGame(
        table(roles.length),
        { ...RULES, ...rules },
        {
            seed: 7,
            roles: Object.fromEntries(roles.map((role, index) => [index + 1, role])),
        },
    );

const close = (game: Game, answers: Partial<Answers> = {}, roll = 0): Game =>
    reducer(game, {
        type: 'close',
        step: game.step,
        answers: { ...NO_ANSWERS, ...answers },
        roll,
        question: '¿Quién ronca?',
        now: 1_000,
    });

const firstNight = (rules: Partial<Rules> = {}, roles?: Role[]) => close(newGame(rules, roles));
/** Up to the morning, with these picks at night and this move by the witch. */
const morningAfter = (
    picks: Answers['picks'],
    dawn: Answers['dawn'] = {},
    rules: Partial<Rules> = {},
) => close(close(firstNight(rules), { picks }), { dawn });
const toVote = (morning: Game) => close(close(morning));

describe('the cards', () => {
    it('grows with the table and always leaves plain villagers', () => {
        for (
            let count = werewolfManifest.minPlayers;
            count <= werewolfManifest.maxPlayers;
            count++
        ) {
            const cards = compose(count, RULES);
            expect(cards).toHaveLength(count);
            const wolves = cards.filter((role) => role === 'lobo').length;
            expect(wolves).toBeGreaterThanOrEqual(1);
            expect(wolves * 2, `wolves with ${count}`).toBeLessThan(count);
            expect(cards.filter((role) => role === 'aldeano').length).toBeGreaterThanOrEqual(2);
            for (const { role, players } of SPECIAL_FROM) {
                expect(cards.filter((card) => card === role)).toHaveLength(
                    count >= players ? 1 : 0,
                );
            }
        }
    });

    it('clamps the wolves to a third of the table', () => {
        expect([5, 6, 7, 11, 12, 16, 17, 18].map((count) => wolfCount(count, null))).toEqual([
            1, 1, 2, 2, 3, 3, 4, 4,
        ]);
        expect(wolfCount(5, 4)).toBe(1);
        expect(wolfCount(10, 4)).toBe(3);
        expect(wolfCount(18, 1)).toBe(1);
    });

    it('leaves out the roles that are switched off', () => {
        const specials = { vidente: false, bruja: true, cazador: false, cupido: false };
        expect(compose(12, { wolves: null, specials })).not.toContain('vidente');
        expect(compose(12, { wolves: null, specials })).toContain('bruja');
    });

    it('deals the whole composition, one card a seat', () => {
        const players = table(9).map((player) => ({ ...player, seat: player.seat * 2 }));
        const { roles } = rollDeal(players, RULES);
        expect(Object.keys(roles).map(Number)).toEqual(players.map(({ seat }) => seat));
        expect(Object.values(roles).sort()).toEqual(compose(9, RULES).sort());
        expect(castOf(roles)[0]).toEqual({ role: 'lobo', count: 2 });
    });

    it('reads the settings', () => {
        const choices: Record<string, string> = {
            [SETTING.wolves]: AUTO,
            [SETTING.debate]: 'off',
            [SETTING.firstNight]: AUTO,
            [SETTING.tie]: 'nobody',
        };
        const settings = { choice: (id: string) => choices[id], flag: () => true };
        expect(rulesFrom(settings, 7)).toEqual({
            ...RULES,
            debateSeconds: 0,
            calmStart: true,
            runoff: false,
        });
        expect(rulesFrom(settings, 8).calmStart).toBe(false);
    });
});

describe('resolveNight', () => {
    type Night = Parameters<typeof resolveNight>[0];
    const night: Night = {
        alive: [1, 2, 3, 4, 5],
        lovers: null,
        attack: null,
        saved: false,
        poison: null,
    };
    const cases: [string, Partial<Night>, [number, Cause][]][] = [
        ['nothing happens', {}, []],
        ['the pack attacks', { attack: 3 }, [[3, 'wolves']]],
        ['the witch saves', { attack: 3, saved: true }, []],
        [
            'the witch poisons',
            { attack: 3, poison: 1 },
            [
                [3, 'wolves'],
                [1, 'poison'],
            ],
        ],
        ['saved and poisoned', { attack: 3, saved: true, poison: 3 }, [[3, 'poison']]],
        ['the same victim twice', { attack: 3, poison: 3 }, [[3, 'wolves']]],
        ['somebody who is already out', { attack: 9 }, []],
        [
            'a lover falls',
            { attack: 3, lovers: [3, 1] },
            [
                [3, 'wolves'],
                [1, 'love'],
            ],
        ],
        ['a saved lover', { attack: 3, saved: true, lovers: [3, 1] }, []],
        [
            'a poisoned lover',
            { poison: 1, lovers: [3, 1] },
            [
                [1, 'poison'],
                [3, 'love'],
            ],
        ],
        [
            'both lovers fall by themselves',
            { attack: 3, poison: 1, lovers: [3, 1] },
            [
                [3, 'wolves'],
                [1, 'poison'],
            ],
        ],
    ];

    it.each(cases)('%s', (_, changes, expected) => {
        const deaths = resolveNight({ ...night, ...changes });
        expect(deaths.map(({ seat, cause }) => [seat, cause])).toEqual(expected);
    });
});

describe('the night', () => {
    it('gives every phone something to do', () => {
        const night = firstNight();
        const tasks = night.alive.map((seat) => taskOf(night, seat));
        expect(tasks).toEqual([
            'attack',
            'attack',
            'look',
            'question',
            'question',
            'couple',
            'question',
            'question',
        ]);
        const dawn = close(night, { picks: { [WOLF]: [ANA] } });
        expect(dawn.alive.every((seat) => taskOf(dawn, seat) !== null)).toBe(true);
        expect(taskOf(dawn, WITCH)).toBe('potion');
    });

    it('keeps the wolves at home on a calm first night, and only then', () => {
        const night = firstNight({ calmStart: true });
        expect(taskOf(night, WOLF)).toBe('question');
        const dawn = close(night, { picks: { [WOLF]: [ANA] } });
        expect(chapterOf(dawn)?.attack).toBeNull();
        expect(taskOf(dawn, WITCH)).toBe('either');
        const second = close(close(toVote(close(dawn))));
        expect(dayOf(second)).toBe(2);
        expect(taskOf(second, WOLF)).toBe('attack');
        expect(taskOf(second, CUPID)).toBe('question');
    });

    it('follows the majority of the pack and lets chance break a tie', () => {
        const night = firstNight();
        const split = { picks: { [WOLF]: [ANA], [WOLF_2]: [LUIS] } };
        expect(chapterOf(close(night, split, 0))?.attack).toBe(ANA);
        expect(chapterOf(close(night, split, 0.99))?.attack).toBe(LUIS);
        expect(chapterOf(close(night, {}, 0.5))?.attack).toBeNull();
    });

    it('counts the question without the answers of whoever had a power', () => {
        const picks = { [WOLF]: [ANA], [SEER]: [ANA], [WITCH]: [LUIS] };
        expect(close(firstNight(), { picks }).pointed).toEqual([LUIS]);
    });

    it('spends each potion once', () => {
        const morning = morningAfter(
            { [WOLF]: [ANA], [WOLF_2]: [ANA] },
            { [WITCH]: { kind: 'save' } },
        );
        expect(morning.alive).toHaveLength(8);
        expect(potionsOf(morning)).toEqual({ life: false, death: true });
        const night = close(close(toVote(morning)));
        const dawn = close(night, { picks: { [WOLF]: [LUIS] } });
        const input = (move: unknown) => ({ [WITCH]: { nonce: nonceOf(dawn), move } });
        expect(collect(dawn, input({ kind: 'save' })).done).toEqual([]);
        expect(collect(dawn, input({ kind: 'poison', target: WOLF })).done).toEqual([WITCH]);
        const after = close(dawn, { dawn: { [WITCH]: { kind: 'poison', target: WOLF } } });
        expect(after.alive).not.toContain(WOLF);
        expect(potionsOf(after)).toEqual({ life: false, death: false });
    });
});

describe('reading the phones', () => {
    const night = firstNight();
    const read = (seat: number, input: object) =>
        collect(night, { [seat]: { nonce: nonceOf(night), ...input } });

    it('takes a draft without counting it as done', () => {
        const answers = read(WOLF, { picks: [ANA], locked: false });
        expect(answers.picks).toEqual({ [WOLF]: [ANA] });
        expect(answers.done).toEqual([]);
        expect(read(WOLF, { picks: [ANA], locked: true }).done).toEqual([WOLF]);
    });

    it.each([
        ['a wolf attacking a wolf', WOLF, { picks: [WOLF_2], locked: true }],
        ['the seer looking at the mirror', SEER, { picks: [SEER], locked: true }],
        ['Cupid with one arrow', CUPID, { picks: [ANA], locked: true }],
        ['Cupid with the same person twice', CUPID, { picks: [ANA, ANA], locked: true }],
        ['a seat that does not exist', ANA, { picks: [99], locked: true }],
        ['two answers', ANA, { picks: [ANA, LUIS], locked: true }],
        ['rubbish', ANA, { picks: 'J1', locked: true }],
        ['an old nonce', ANA, { nonce: 'old', picks: [LUIS], locked: true }],
    ])('drops %s', (_, seat, input) => {
        expect(read(seat, input)).toEqual(NO_ANSWERS);
    });

    it('does not listen to whoever is out, except the hunter for a last shot', () => {
        const morning = morningAfter({ [WOLF]: [HUNTER] });
        expect(morning.hunter).toBe(HUNTER);
        const aim = close(morning);
        expect(aim.phase).toBe('hunter');
        const input = { nonce: nonceOf(aim), vote: WOLF };
        expect(collect(aim, { [HUNTER]: input, [ANA]: input }).votes).toEqual({ [HUNTER]: WOLF });
        const vote = close(close(close(aim, { votes: { [HUNTER]: WOLF } })));
        expect(vote.phase).toBe('vote');
        expect(collect(vote, { [HUNTER]: { nonce: nonceOf(vote), vote: ANA } }).done).toEqual([]);
    });

    it('takes a blank vote but not one for yourself', () => {
        const vote = toVote(morningAfter({}));
        const cast = (target: unknown) =>
            collect(vote, { [ANA]: { nonce: nonceOf(vote), vote: target } }).votes;
        expect(cast(BLANK)).toEqual({ [ANA]: BLANK });
        expect(cast(ANA)).toEqual({});
        expect(cast(LUIS)).toEqual({ [ANA]: LUIS });
        expect(cast('8')).toEqual({});
    });
});

describe('moving on by itself', () => {
    it('waits for a split pack', () => {
        const night = firstNight();
        const done = night.alive;
        const agreed = { [WOLF]: [ANA], [WOLF_2]: [ANA] };
        expect(isSettled(night, { ...NO_ANSWERS, done, picks: agreed })).toBe(true);
        const split = { [WOLF]: [ANA], [WOLF_2]: [LUIS] };
        expect(isSettled(night, { ...NO_ANSWERS, done, picks: split })).toBe(false);
        expect(isSettled(night, { ...NO_ANSWERS, done: done.slice(1), picks: agreed })).toBe(false);
    });

    it('votes when more than half want to', () => {
        const debate = close(morningAfter({}));
        expect(debate.phase).toBe('debate');
        expect(isSettled(debate, { ...NO_ANSWERS, done: [1, 2, 3, 4] })).toBe(false);
        expect(isSettled(debate, { ...NO_ANSWERS, done: [1, 2, 3, 4, 5] })).toBe(true);
    });

    it('closes a phase only once', () => {
        const night = firstNight();
        const action = {
            type: 'close',
            step: night.step,
            answers: NO_ANSWERS,
            roll: 0,
            question: '',
            now: 0,
        } as const;
        const dawn = reducer(night, action);
        expect(reducer(dawn, action)).toBe(dawn);
    });
});

describe('the vote', () => {
    const cases: [string, Record<number, number>, Outcome][] = [
        ['the most voted leaves', { 1: 3, 2: 3, 4: 1 }, { out: 3 }],
        ['a tie', { 1: 3, 2: 4 }, { tied: [3, 4] }],
        ['more blanks', { 1: 3, 2: BLANK, 4: BLANK }, { spared: true }],
        ['as many blanks', { 1: 3, 2: BLANK }, { spared: true }],
        ['nobody votes', {}, { spared: true }],
    ];

    it.each(cases)('%s', (_, votes, outcome) => {
        expect(countVotes(votes)).toEqual(outcome);
    });

    it('goes to a second round once, only among the tied', () => {
        const vote = toVote(morningAfter({}));
        const second = close(vote, { votes: { [ANA]: WOLF, [LUIS]: SEER } });
        expect(second.phase).toBe('vote');
        expect(second.candidates).toEqual([WOLF, SEER]);
        const elsewhere = { [ANA]: { nonce: nonceOf(second), vote: LUIS } };
        expect(collect(second, elsewhere).votes).toEqual({});
        const verdict = close(second, { votes: { [ANA]: WOLF, [LUIS]: SEER } });
        expect(verdict.phase).toBe('verdict');
        expect(verdict.alive).toHaveLength(8);
        expect(chapterOf(verdict)?.spared).toBe(true);
    });

    it('spares everybody in a tie when the table says so', () => {
        const vote = toVote(morningAfter({}, {}, { runoff: false }));
        expect(close(vote, { votes: { [ANA]: WOLF, [LUIS]: SEER } }).phase).toBe('verdict');
    });

    it('takes the lover along', () => {
        const vote = toVote(morningAfter({ [CUPID]: [ANA, WOLF] }));
        const verdict = close(vote, { votes: { [SEER]: ANA } });
        expect(verdict.fallen).toEqual([
            { seat: ANA, cause: 'vote' },
            { seat: WOLF, cause: 'love' },
        ]);
        expect(afterNews(verdict)).toBe('night');
        expect(leadsToNight(verdict)).toBe(true);
    });
});

describe('the hunter', () => {
    it('shoots before the day goes on, and before anybody wins', () => {
        const roles: Role[] = ['lobo', 'cazador', 'aldeano', 'aldeano'];
        const morning = close(close(firstNight({}, roles), { picks: { 1: [2] } }));
        const vote = close(close(close(close(morning), { votes: { 2: 3 } })));
        // Two left, one of them a wolf: over, but not before the shot was fired.
        expect(vote.phase).toBe('final');
        const lucky = close(close(morning), { votes: { 2: 1 } });
        expect(lucky.phase).toBe('shot');
        expect(winnerOf(lucky)).toBe('village');
        expect(afterNews(lucky)).toBe('final');
    });

    it('goes back to the night after falling in a vote', () => {
        const verdict = close(toVote(morningAfter({})), { votes: { [ANA]: HUNTER } });
        const shot = close(close(verdict), { votes: { [HUNTER]: BLANK } });
        expect(shot.phase).toBe('shot');
        expect(shot.fallen).toEqual([]);
        expect(afterNews(shot)).toBe('night');
    });

    it('does not block the table if the phone is gone', () => {
        const aim = close(morningAfter({ [WOLF]: [HUNTER] }));
        expect(close(aim).phase).toBe('shot');
    });

    it('breaks a heart with the shot', () => {
        const morning = morningAfter({ [WOLF]: [HUNTER], [CUPID]: [ANA, LUIS] });
        const shot = close(close(morning), { votes: { [HUNTER]: ANA } });
        expect(shot.fallen.map(({ cause }) => cause)).toEqual(['hunter', 'love']);
    });
});

describe('who wins', () => {
    const roles: Record<number, Role> = { 1: 'lobo', 2: 'lobo', 3: 'vidente', 4: 'aldeano' };

    const cases: [string, number[], Couple | null, Winner | null][] = [
        ['nobody left', [], null, 'nobody'],
        ['no wolves', [3, 4], null, 'village'],
        ['parity', [1, 3], null, 'wolves'],
        ['only wolves', [1, 2], null, 'wolves'],
        ['one wolf against two', [1, 3, 4], null, null],
        ['lovers of different sides, alone', [1, 3], [1, 3], 'lovers'],
        ['two wolves in love', [1, 2], [1, 2], 'wolves'],
        ['two villagers in love', [3, 4], [3, 4], 'village'],
        ['mixed lovers with company', [1, 3, 4], [1, 3], null],
    ];

    it.each(cases)('%s', (_, alive, lovers, winner) => {
        expect(winnerOf({ alive, roles, lovers })).toBe(winner);
    });

    it('celebrates with the whole side, out or not', () => {
        const players = table(4);
        expect(winningSeats({ players, alive: [3], roles, lovers: null })).toEqual([3, 4]);
        expect(winningSeats({ players, alive: [1, 3], roles, lovers: [1, 3] })).toEqual([1, 3]);
        expect(winningSeats({ players, alive: [], roles, lovers: null })).toEqual([]);
    });
});

describe('somebody goes home', () => {
    it('takes nobody along and fires no shot', () => {
        const morning = morningAfter({ [CUPID]: [HUNTER, ANA] });
        const debate = close(morning);
        const left = reducer(debate, { type: 'leave', seat: HUNTER });
        expect(left.alive).toEqual(debate.alive.filter((seat) => seat !== HUNTER));
        expect(left.lovers).toBeNull();
        expect(left.hunter).toBeNull();
        expect(left.phase).toBe('debate');
        expect(reducer(left, { type: 'leave', seat: HUNTER })).toBe(left);
    });

    it('ends the game when the last wolf leaves', () => {
        const first = reducer(firstNight(), { type: 'leave', seat: WOLF });
        expect(first.phase).toBe('night');
        const second = reducer(first, { type: 'leave', seat: WOLF_2 });
        expect(second.phase).toBe('final');
        expect(second.step).toBe(first.step + 1);
        expect(winnerOf(second)).toBe('village');
    });

    it('lets the news be read first', () => {
        const morning = morningAfter({ [WOLF]: [ANA] });
        const alone = [WOLF, WOLF_2].reduce<Game>(
            (game, seat) => reducer(game, { type: 'leave', seat }),
            morning,
        );
        expect(alone.phase).toBe('morning');
        expect(afterNews(alone)).toBe('final');
    });
});

describe('a rematch', () => {
    it('deals again on channels nobody has used', () => {
        const game = close(firstNight());
        const again = reducer(game, { type: 'restart', deal: { seed: 1, roles: game.roles } });
        expect(again.phase).toBe('cards');
        expect(again.step).toBe(game.step + 1);
        expect(again.firstStep).toBe(again.step);
        expect(again.log).toEqual([]);
    });

    it('goes through the lobby before running out of channels', () => {
        expect(canRestart({ step: 100 })).toBe(true);
        expect(canRestart({ step: 950 })).toBe(false);
    });
});

/** A whole game with phones that answer at random; returns every state it went through. */
const playAtRandom = (count: number, rules: Partial<Rules>): Game[] => {
    const players = table(count);
    const full = { ...RULES, ...rules };
    const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
    let game = createGame(players, full, rollDeal(players, full));
    const states = [game];
    while (game.phase !== 'final' && states.length < 400) {
        const nonce = nonceOf(game);
        const inputs = Object.fromEntries(
            players.map(({ seat }) => {
                const picks = [pick(game.alive), pick(game.alive)].slice(
                    0,
                    taskOf(game, seat) === 'couple' ? 2 : 1,
                );
                const move = pick([
                    { kind: 'a' },
                    { kind: 'b' },
                    { kind: 'save' },
                    { kind: 'poison', target: pick(game.alive) },
                ]);
                return [seat, { nonce, picks, locked: true, move, vote: pick(game.alive) }];
            }),
        );
        game = close(game, collect(game, inputs), Math.random());
        states.push(game);
    }
    return states;
};

describe('whole games', () => {
    it.each([5, 6, 7, 8, 12, 18])('with %i players they always end', (count) => {
        for (let i = 0; i < 40; i++) {
            const states = playAtRandom(count, { calmStart: i % 2 === 0, runoff: i % 3 !== 0 });
            const last = states[states.length - 1];
            expect(last.phase).toBe('final');
            expect(winnerOf(last)).not.toBeNull();
            const gone = last.log.flatMap(({ deaths }) => deaths.map(({ seat }) => seat));
            expect(new Set(gone).size).toBe(gone.length);
            expect(gone.length + last.alive.length).toBe(count);
        }
    });

    it('come back whole from storage at any point', () => {
        for (const state of playAtRandom(12, {})) {
            expect(reviveGame(JSON.parse(JSON.stringify(state)))).toEqual(state);
        }
    });

    it.each([
        ['nothing', null],
        ['an unknown phase', { phase: 'siesta' }],
        ['a player without a card', { roles: { 1: 'lobo' } }],
        ['a card that does not exist', { roles: { ...newGame().roles, 1: 'alcalde' } }],
        ['a night without a chapter', { log: [] }],
        ['somebody alive who is not playing', { alive: [1, 99] }],
        ['a couple of one', { lovers: [1] }],
        ['rules from another version', { rules: {} }],
    ])('are not trusted with %s', (_, damage) => {
        const saved: unknown = JSON.parse(JSON.stringify(firstNight()));
        expect(reviveGame(saved)).not.toBeNull();
        expect(reviveGame(damage && { ...firstNight(), ...damage })).toBeNull();
    });
});
