import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { spyfallContent } from './content';
import {
    Action,
    createGame,
    Deal,
    DEFAULT_RULES,
    Game,
    isCondemned,
    isLastHand,
    leadersOf,
    nonceOf,
    publicStateOf,
    rankOf,
    readAnswers,
    readInput,
    reducer,
    reviveGame,
    rollDeal,
    Rules,
    rulesFrom,
    secretsOf,
    spyCount,
    standings,
} from './domain';
import { OFF, SETTING, spyfallManifest } from './manifest';

const PLACES = Object.values(spyfallContent.packs).flat();
const MINUTE = 60_000;

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

/** The first `spies` seats are the spies. */
const dealFor = (count: number, spies = 1, hand = 'h'): Deal => ({
    hand,
    place: 'Playa',
    pool: ['Banco', 'Playa', 'Zoo'],
    spies: table(spies).map(({ seat }) => seat),
    roles: Object.fromEntries(
        table(count)
            .slice(spies)
            .map(({ seat }) => [seat, `rol ${seat}`]),
    ),
    asker: 2,
});

const play = (game: Game, ...actions: Action[]): Game => actions.reduce(reducer, game);

const talking = (count = 4, { spies = 1, rules = DEFAULT_RULES } = {}): Game =>
    play(createGame(table(count), rules, dealFor(count, spies)), { type: 'begin', now: 0 });

const accuse = (accuser: number, accused: number, now = MINUTE): Action => ({
    type: 'accuse',
    accuser,
    accused,
    now,
});

const everyoneSays = (count: number, yes: boolean): Record<number, boolean> =>
    Object.fromEntries(table(count).map(({ seat }) => [seat, yes]));

describe('dealing', () => {
    it.each([3, 7, 8, 12])('deals a full hand to %i players', (count) => {
        for (let i = 0; i < 50; i++) {
            const players = table(count);
            const place = PLACES[i];
            const deal = rollDeal({ place, places: PLACES, players, rules: DEFAULT_RULES });
            expect(deal.pool).toHaveLength(DEFAULT_RULES.places);
            expect(new Set(deal.pool).size).toBe(deal.pool.length);
            expect(deal.pool).toContain(place.name);
            expect(deal.spies).toHaveLength(count >= 8 ? 2 : 1);
            expect(Object.keys(deal.roles)).toHaveLength(count - deal.spies.length);
            for (const { seat } of players) {
                expect(deal.spies.includes(seat)).toBe(deal.roles[seat] === undefined);
            }
            expect(players.map(({ seat }) => seat)).toContain(deal.asker);
        }
    });

    it('lists the whole deck when it is smaller than the list', () => {
        const deck = PLACES.slice(0, 5);
        const deal = rollDeal({
            place: deck[2],
            places: deck,
            players: table(3),
            rules: DEFAULT_RULES,
        });
        expect(new Set(deal.pool)).toEqual(new Set(deck.map(({ name }) => name)));
    });

    it('only adds a second spy to a big table that wants one', () => {
        expect([7, 8, 12].map((count) => spyCount(count, true))).toEqual([1, 2, 2]);
        expect(spyCount(12, false)).toBe(1);
    });
});

describe('the clock', () => {
    it('starts once the cards have been read', () => {
        const game = createGame(table(4), DEFAULT_RULES, dealFor(4));
        expect(game).toMatchObject({ phase: 'cards', endsAt: null });
        expect(talking()).toMatchObject({ phase: 'talk', endsAt: 8 * MINUTE });
    });

    it('stops during an accusation and goes on from there', () => {
        const accused = play(talking(), accuse(2, 1));
        expect(accused).toMatchObject({ endsAt: null, remainingMs: 7 * MINUTE });
        const resumed = play(accused, {
            type: 'closeAccusation',
            votes: { 3: false, 4: true },
            now: 5 * MINUTE,
        });
        expect(resumed).toMatchObject({
            phase: 'talk',
            endsAt: 12 * MINUTE,
            acquittal: { accuser: 2, accused: 1, doubters: [3] },
        });
    });

    it('opens the vote when it runs out, not before', () => {
        expect(play(talking(), { type: 'timeUp', now: 8 * MINUTE - 1 }).phase).toBe('talk');
        expect(play(talking(), { type: 'timeUp', now: 8 * MINUTE }).phase).toBe('vote');
    });

    it('can be left out, and then the host calls the vote', () => {
        const game = talking(4, { rules: { ...DEFAULT_RULES, minutes: 0 } });
        expect(game.endsAt).toBeNull();
        expect(play(game, { type: 'timeUp', now: 1e12 }).phase).toBe('talk');
        expect(play(game, { type: 'callVote' }).phase).toBe('vote');
    });
});

describe('accusing', () => {
    it('gives the table the hand, and the accuser one more point', () => {
        const game = play(talking(), accuse(2, 1), {
            type: 'closeAccusation',
            votes: { 3: true, 4: true },
            now: 0,
        });
        expect(game.result).toEqual({
            winner: 'table',
            ending: { why: 'accused', accuser: 2, seat: 1 },
            gained: { 1: 0, 2: 2, 3: 1, 4: 1 },
        });
        expect(game.scores).toEqual({ 1: 0, 2: 2, 3: 1, 4: 1 });
    });

    it('gives the spy the hand when an innocent is condemned', () => {
        const game = play(talking(), accuse(1, 2), {
            type: 'closeAccusation',
            votes: { 3: true, 4: true },
            now: 0,
        });
        expect(game.result).toMatchObject({ winner: 'spies', gained: { 1: 4, 2: 0, 3: 0 } });
    });

    it('is one per player and hand, and never against oneself or a stranger', () => {
        const game = play(talking(), accuse(2, 1), {
            type: 'closeAccusation',
            votes: { 3: false },
            now: 0,
        });
        expect(reducer(game, accuse(2, 3))).toBe(game);
        expect(reducer(game, accuse(3, 3))).toBe(game);
        expect(reducer(game, accuse(3, 9))).toBe(game);
        expect(reducer(game, accuse(9, 3))).toBe(game);
        expect(reducer(game, accuse(3, 2)).phase).toBe('accuse');
    });

    it('ignores what the accused has to say about it', () => {
        const game = play(talking(), accuse(2, 1), {
            type: 'closeAccusation',
            votes: { ...everyoneSays(4, true), 1: false },
            now: 0,
        });
        expect(game.result?.winner).toBe('table');
    });

    it('needs unanimity, except for one doubt when there are two spies', () => {
        expect(isCondemned(3, { 2: true, 3: true, 4: true }, 1)).toBe(true);
        expect(isCondemned(3, { 2: true, 3: true, 4: false }, 1)).toBe(false);
        const seven = everyoneSays(7, true);
        expect(isCondemned(7, { ...seven, 1: false }, 2)).toBe(true);
        expect(isCondemned(7, { ...seven, 1: false, 2: false }, 2)).toBe(false);
    });

    it('needs more than half the table when the host stops waiting', () => {
        expect(isCondemned(2, { 2: true }, 1)).toBe(false);
        expect(isCondemned(5, { 2: true, 3: true }, 1)).toBe(false);
        expect(isCondemned(5, { 2: true, 3: true, 4: true }, 1)).toBe(true);
    });
});

describe('the spy stops the clock', () => {
    const stopped = play(talking(), { type: 'stop', seat: 1, now: MINUTE });

    it('is only for spies', () => {
        const game = talking();
        expect(reducer(game, { type: 'stop', seat: 2, now: MINUTE })).toBe(game);
        expect(stopped).toMatchObject({ phase: 'guess', guesser: 1, endsAt: null });
    });

    it('wins with the right place and loses with any other', () => {
        expect(play(stopped, { type: 'guess', place: 'Playa' }).result).toMatchObject({
            winner: 'spies',
            ending: { why: 'guessed' },
            gained: { 1: 4 },
        });
        expect(play(stopped, { type: 'guess', place: 'Zoo' }).result).toMatchObject({
            winner: 'table',
            gained: { 1: 0, 2: 1, 3: 1, 4: 1 },
        });
    });

    it('loses by not answering, and cannot name a place off the list', () => {
        expect(play(stopped, { type: 'guess', place: null }).result?.winner).toBe('table');
        expect(reducer(stopped, { type: 'guess', place: 'Marte' })).toBe(stopped);
    });
});

describe('the final vote', () => {
    const close = (votes: Record<number, number>, count = 4, spies = 1) =>
        play(talking(count, { spies }), { type: 'callVote' }, { type: 'closeVote', votes }).result;

    it('catches the most voted', () => {
        expect(close({ 1: 2, 2: 1, 3: 1, 4: 2 })).toMatchObject({
            winner: 'spies',
            ending: { why: 'escaped' },
            gained: { 1: 2, 2: 0 },
        });
        expect(close({ 1: 2, 2: 1, 3: 1, 4: 1 })).toMatchObject({
            winner: 'table',
            gained: { 1: 0, 2: 1, 3: 1, 4: 1 },
        });
        expect(close({ 1: 2, 3: 2, 4: 2 })).toMatchObject({ winner: 'spies', gained: { 1: 4 } });
    });

    it('lets the spy go when nobody votes', () => {
        expect(close({})).toMatchObject({ winner: 'spies', ending: { why: 'escaped' } });
    });

    it('treats a tie between the two spies as a catch', () => {
        expect(close({ 3: 1, 4: 1, 5: 2, 6: 2 }, 8, 2)).toMatchObject({
            winner: 'table',
            gained: { 1: 0, 2: 0, 3: 1 },
        });
        expect(close({ 3: 1, 4: 1, 5: 3, 6: 3 }, 8, 2)).toMatchObject({
            winner: 'spies',
            gained: { 1: 2, 2: 2, 3: 0 },
        });
    });
});

describe('from hand to hand', () => {
    const reveal = (rules: Rules = DEFAULT_RULES) =>
        play(
            talking(4, { rules }),
            { type: 'callVote' },
            { type: 'closeVote', votes: { 2: 1, 3: 1 } },
        );

    it('keeps the score and forgets the rest', () => {
        const next = play(reveal(), { type: 'next', deal: dealFor(4, 1, 'h2') });
        expect(next).toMatchObject({
            phase: 'cards',
            round: 2,
            deals: 2,
            spent: [],
            result: null,
            remainingMs: 8 * MINUTE,
            scores: { 1: 0, 2: 1, 3: 1, 4: 1 },
        });
    });

    it('ends after the last one, or when the host has had enough', () => {
        const single = reveal({ ...DEFAULT_RULES, hands: 1 });
        expect(isLastHand(single)).toBe(true);
        expect(play(single, { type: 'next', deal: dealFor(4) }).phase).toBe('final');
        const endless = reveal({ ...DEFAULT_RULES, hands: null });
        expect(isLastHand(endless)).toBe(false);
        expect(play(endless, { type: 'end' }).phase).toBe('final');
    });

    it('never reuses a channel, not even after a rematch or a redeal', () => {
        const redealt = play(talking(), { type: 'redeal', deal: dealFor(4, 1, 'h2') });
        expect(redealt).toMatchObject({ phase: 'cards', round: 1, deals: 2 });
        const rematch = play(reveal(), { type: 'end' }, { type: 'restart', deal: dealFor(4) });
        expect(rematch).toMatchObject({ phase: 'cards', round: 1, deals: 2, scores: {} });
    });

    it('shares places on the scoreboard', () => {
        const board = standings({ players: table(3), scores: { 1: 2, 2: 4, 3: 4 } });
        expect(board.map(({ id }) => id)).toEqual([2, 3, 1]);
        expect(leadersOf(board).map(({ id }) => id)).toEqual([2, 3]);
        expect([1, 2, 3, 9].map((seat) => rankOf(board, seat))).toEqual([3, 1, 1, 0]);
        expect(leadersOf(standings({ players: table(3), scores: {} }))).toEqual([]);
    });
});

describe('what phones say', () => {
    it.each([
        ['another step', { nonce: 'old', kind: 'ready' }],
        ['no kind', { nonce: 'n' }],
        ['a seat that is text', { nonce: 'n', kind: 'vote', seat: '1' }],
        ['a verdict that is not one', { nonce: 'n', kind: 'verdict', yes: 'sí' }],
        ['a place that is not text', { nonce: 'n', kind: 'guess', place: 3 }],
        ['nothing', null],
    ])('rejects %s', (_, value) => {
        expect(readInput(value, 'n')).toBeNull();
    });

    it('believes only what each seat may say', () => {
        const game = talking();
        const nonce = nonceOf(game);
        const answers = readAnswers(game, {
            2: { nonce, kind: 'stop' },
            3: { nonce, kind: 'accuse', seat: 3 },
            4: { nonce, kind: 'accuse', seat: 9 },
            9: { nonce, kind: 'accuse', seat: 1 },
        });
        expect(answers).toMatchObject({ stop: null, accusation: null });
        expect(readAnswers(game, { 1: { nonce, kind: 'stop' } }).stop).toBe(1);
        expect(readAnswers(game, { 3: { nonce, kind: 'accuse', seat: 1 } }).accusation).toEqual({
            accuser: 3,
            accused: 1,
        });
    });

    it('leaves the accused and the accuser out of the count', () => {
        const game = play(talking(), accuse(2, 1));
        const vote = { nonce: nonceOf(game), kind: 'verdict', yes: false };
        expect(readAnswers(game, { 1: vote, 2: vote, 3: vote }).verdicts).toEqual({ 3: false });
    });

    it('does not count a vote for oneself', () => {
        const game = play(talking(), { type: 'callVote' });
        const nonce = nonceOf(game);
        expect(
            readAnswers(game, {
                1: { nonce, kind: 'vote', seat: 1 },
                2: { nonce, kind: 'vote', seat: 1 },
            }).votes,
        ).toEqual({ 2: 1 });
    });
});

describe('what each one gets to see', () => {
    const publicOf = (game: Game) => publicStateOf(game, 1_001, readAnswers(game, {}));

    it('tells the spy apart only on the spy’s own phone', () => {
        const secrets = secretsOf(talking());
        expect(secrets[1]).toEqual({ hand: 'h', spy: true });
        expect(secrets[2]).toEqual({ hand: 'h', spy: false, place: 'Playa', role: 'rol 2' });
    });

    it('keeps the truth out of the public state until the reveal', () => {
        const game = talking();
        const stages = [
            createGame(table(4), DEFAULT_RULES, dealFor(4)),
            game,
            play(game, accuse(2, 1)),
            play(game, { type: 'callVote' }),
            play(game, { type: 'stop', seat: 1, now: 0 }),
        ];
        for (const stage of stages) {
            const state = publicOf(stage);
            expect(state).toMatchObject({ truth: null, result: null });
            expect(JSON.stringify(state)).not.toContain('rol ');
        }
        const over = play(game, { type: 'callVote' }, { type: 'closeVote', votes: {} });
        expect(publicOf(over).truth).toMatchObject({ place: 'Playa', spies: [1] });
    });
});

describe('after a reload', () => {
    const game = talking();
    const stages: Game[] = [
        createGame(table(4), DEFAULT_RULES, dealFor(4)),
        game,
        play(game, accuse(2, 1)),
        play(game, accuse(2, 1), { type: 'closeAccusation', votes: { 3: false }, now: 0 }),
        play(game, { type: 'callVote' }),
        play(game, { type: 'stop', seat: 1, now: 0 }),
        play(game, { type: 'stop', seat: 1, now: 0 }, { type: 'guess', place: 'Zoo' }),
        play(game, { type: 'callVote' }, { type: 'closeVote', votes: {} }),
        play(game, { type: 'callVote' }, { type: 'closeVote', votes: {} }, { type: 'end' }),
    ];

    it.each(stages.map((stage) => [stage.phase, stage] as const))(
        'comes back to %s as it was',
        (_, stage) => {
            expect(reviveGame(JSON.parse(JSON.stringify(stage)))).toEqual(stage);
        },
    );

    it.each([
        ['nothing', null],
        ['the old payload', { location: 'Playa', roleBySeat: ['x'], spySeat: 1 }],
        ['no players', { ...game, players: [] }],
        ['a spy who is not here', { ...game, deal: { ...game.deal, spies: [9] } }],
        ['a place off the list', { ...game, deal: { ...game.deal, place: 'Marte' } }],
        ['a player without a card', { ...game, deal: { ...game.deal, roles: {} } }],
        ['a clock that is gone', { ...game, endsAt: null }],
        ['an accusation without one', { ...game, phase: 'accuse' }],
        ['a guess by nobody', { ...game, phase: 'guess' }],
        ['a reveal without a result', { ...game, phase: 'reveal' }],
    ])('does not trust %s', (_, raw) => {
        expect(reviveGame(raw)).toBeNull();
    });
});

describe('settings', () => {
    it('reads every choice the manifest offers', () => {
        const settings = spyfallManifest.settings ?? [];
        const optionsOf = (id: string): string[] => {
            const setting = settings.find((candidate) => candidate.id === id);
            return setting?.kind === 'choice' ? setting.options.map(({ value }) => value) : [];
        };
        for (const minutes of optionsOf(SETTING.minutes)) {
            for (const hands of optionsOf(SETTING.hands)) {
                for (const places of optionsOf(SETTING.places)) {
                    const chosen: Record<string, string> = { minutes, hands, places };
                    expect(rulesFrom({ choice: (id) => chosen[id], flag: () => true })).toEqual({
                        minutes: minutes === OFF ? 0 : Number(minutes),
                        hands: hands === OFF ? null : Number(hands),
                        places: Number(places),
                        twoSpies: true,
                    });
                }
            }
        }
    });

    it('has the documented defaults', () => {
        const defaults = Object.fromEntries(
            (spyfallManifest.settings ?? []).map((setting) => [setting.id, setting.default]),
        );
        expect(
            rulesFrom({
                choice: (id) => String(defaults[id]),
                flag: (id) => defaults[id] === true,
            }),
        ).toEqual(DEFAULT_RULES);
    });
});
