import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { sinDecirloContent, type Card } from './content';
import {
    afterTurn,
    applyMarks,
    bestDescribers,
    CARDS_AHEAD,
    cardsWanted,
    createGame,
    currentCard,
    dealtCards,
    DEFAULT_RULES,
    Game,
    HAND_SIZE,
    lastResolved,
    nextOutcome,
    Outcome,
    outcomesOf,
    passesLeft,
    pointsOf,
    randomTeams,
    readBuzzes,
    readGo,
    readMarks,
    readReview,
    reducer,
    reviveGame,
    Rules,
    rulesFrom,
    stepOf,
    Team,
    teamsAreValid,
    totalRounds,
    winnerOf,
} from './domain';
import { SETTING, sinDecirloManifest } from './manifest';

const CARDS: Card[] = Object.values(sinDecirloContent.packs).flat();

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

const PAIRS: Record<number, Team> = { 1: 0, 2: 1, 3: 0, 4: 1 };

const start = (rules: Partial<Rules> = {}, count = 4, teams = PAIRS): Game =>
    reducer(createGame(table(count), { ...DEFAULT_RULES, ...rules }), {
        type: 'start',
        teams,
        nonce: 'n1',
        fresh: CARDS.slice(0, HAND_SIZE),
    });

const playing = (rules: Partial<Rules> = {}): Game => reducer(start(rules), { type: 'go', now: 0 });

/** A whole turn with these outcomes, up to and including the confirmation. */
const turnOf = (game: Game, outcomes: Outcome[], nonce: string): Game => {
    let next = reducer(game, { type: 'go', now: 0 });
    next = reducer(next, {
        type: 'marks',
        marks: outcomes.map((outcome) => (outcome === 'hit' ? 'hit' : 'pass')),
        pardons: [],
    });
    next = reducer(next, { type: 'close' });
    // The card that was on show when the time ran out comes last.
    next = reducer(next, {
        type: 'review',
        outcomes: [...outcomes, 'pass'],
    });
    const { hand } = next;
    const fresh = CARDS.filter((card) => !hand.includes(card)).slice(0, cardsWanted(next));
    return reducer(next, { type: 'next', nonce, fresh });
};

const hits = (count: number): Outcome[] => Array.from({ length: count }, (): Outcome => 'hit');

describe('rules', () => {
    const read = (chosen: Record<string, string>) =>
        rulesFrom({
            choice: (id) => {
                const setting = sinDecirloManifest.settings?.find((entry) => entry.id === id);
                if (setting?.kind !== 'choice') throw new Error(id);
                return chosen[id] ?? setting.default;
            },
        });

    it('come from the manifest', () => {
        expect(read({})).toEqual(DEFAULT_RULES);
        expect(read({ [SETTING.goal]: 'rounds-5', [SETTING.passes]: 'free' })).toEqual({
            ...DEFAULT_RULES,
            rounds: 5,
            passes: null,
        });
        expect(read({ [SETTING.goal]: 'points-20' })).toEqual({ ...DEFAULT_RULES, points: 20 });
    });

    it('let everybody describe on auto', () => {
        expect(totalRounds(start())).toBe(4);
        const five: Record<number, Team> = { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 };
        expect(totalRounds(start({}, 5, five))).toBe(3);
        expect(totalRounds(start({ rounds: 5 }))).toBe(5);
        expect(totalRounds(start({ points: 20 }))).toBeNull();
    });
});

describe('teams', () => {
    it('are halves of the table', () => {
        for (let count = 4; count <= 12; count++) {
            const players = table(count);
            const teams = randomTeams(players);
            expect(teamsAreValid(players, teams)).toBe(true);
            const blue = players.filter(({ seat }) => teams[seat] === 0).length;
            expect(blue).toBe(Math.ceil(count / 2));
        }
    });

    it('do not start with somebody alone', () => {
        const alone: Record<number, Team> = { 1: 0, 2: 1, 3: 1, 4: 1 };
        expect(start({}, 4, alone).phase).toBe('setup');
    });
});

describe('a turn', () => {
    it('runs against a deadline from the moment the describer starts', () => {
        expect(start().endsAt).toBeNull();
        const game = reducer(start({ seconds: 45 }), { type: 'go', now: 1_000 });
        expect(game.phase).toBe('play');
        expect(game.endsAt).toBe(46_000);
        expect(reducer(game, { type: 'go', now: 9_000 })).toBe(game);
    });

    it('moves on with every mark, however many times it arrives', () => {
        const marks = { type: 'marks', marks: ['hit', 'pass', 'hit'], pardons: [] } as const;
        const once = reducer(playing(), { ...marks, marks: [...marks.marks], pardons: [] });
        const twice = reducer(once, { ...marks, marks: [...marks.marks], pardons: [] });
        expect(twice.plays).toEqual(once.plays);
        expect(currentCard(once.plays)).toBe(3);
        expect(pointsOf(outcomesOf(once.plays))).toBe(2);
    });

    it('does not take more passes than allowed', () => {
        const game = reducer(playing({ passes: 1 }), {
            type: 'marks',
            marks: ['pass', 'hit', 'pass'],
            pardons: [],
        });
        expect(outcomesOf(game.plays)).toEqual(['pass', 'hit']);
        expect(currentCard(game.plays)).toBe(2);
        expect(passesLeft(game.plays, 1)).toBe(0);
        expect(passesLeft(game.plays, null)).toBeNull();
    });

    it('costs one point per slip, whoever is faster to buzz', () => {
        const slip = { card: 0, attempt: 0 };
        const game = reducer(playing(), { type: 'buzz', buzzes: [slip, slip] });
        expect(outcomesOf(game.plays)).toEqual(['buzz']);
        expect(currentCard(game.plays)).toBe(1);
        expect(reducer(game, { type: 'buzz', buzzes: [slip] })).toBe(game);
    });

    it('accepts a buzz on the card just guessed, but not on one nobody has seen', () => {
        const hit = reducer(playing(), { type: 'marks', marks: ['hit'], pardons: [] });
        const late = reducer(hit, { type: 'buzz', buzzes: [{ card: 0, attempt: 0 }] });
        expect(outcomesOf(late.plays)).toEqual(['buzz']);
        expect(reducer(hit, { type: 'buzz', buzzes: [{ card: 2, attempt: 0 }] })).toBe(hit);
    });

    it('gives the card back when a buzz is undone, and the old buzz stays undone', () => {
        const slip = { type: 'buzz' as const, buzzes: [{ card: 0, attempt: 0 }] };
        const buzzed = reducer(playing(), slip);
        const byHost = reducer(buzzed, { type: 'pardon', card: 0 });
        const byDescriber = reducer(buzzed, { type: 'marks', marks: [], pardons: [1] });
        for (const game of [byHost, byDescriber]) {
            expect(currentCard(game.plays)).toBe(0);
            expect(reducer(game, slip)).toBe(game);
            const again = reducer(game, { type: 'buzz', buzzes: [{ card: 0, attempt: 1 }] });
            expect(outcomesOf(again.plays)).toEqual(['buzz']);
        }
    });

    it('recovers the hit under a buzz that is undone', () => {
        const hit = reducer(playing(), { type: 'marks', marks: ['hit'], pardons: [] });
        const buzzed = reducer(hit, { type: 'buzz', buzzes: [{ card: 0, attempt: 0 }] });
        const undone = reducer(buzzed, { type: 'pardon', card: 0 });
        expect(outcomesOf(undone.plays)).toEqual(['hit']);
    });

    it('shows on the phone what the host will end up with', () => {
        const buzzed = reducer(playing(), { type: 'buzz', buzzes: [{ card: 0, attempt: 0 }] });
        const mine = { marks: [null, 'hit' as const], pardons: [] };
        const onPhone = applyMarks(buzzed.plays, mine, { cards: HAND_SIZE, passes: 3 });
        expect(onPhone).toEqual(reducer(buzzed, { type: 'marks', ...mine }).plays);
        expect(lastResolved(onPhone)).toBe(1);
    });

    it('sends out a few cards ahead, and never takes back one it sent', () => {
        const game = playing();
        expect(dealtCards(game)).toHaveLength(1 + CARDS_AHEAD);
        const hit = reducer(game, { type: 'marks', marks: ['hit', 'hit'], pardons: [] });
        const undone = reducer(hit, { type: 'marks', marks: ['hit', null], pardons: [] });
        expect(currentCard(undone.plays)).toBe(1);
        expect(dealtCards(undone)).toEqual(dealtCards(hit));
        expect(dealtCards(hit)).toHaveLength(3 + CARDS_AHEAD);
    });

    it('is topped up without repeating a card', () => {
        const game = playing();
        const fresh = CARDS.slice(HAND_SIZE - 2, HAND_SIZE + 3);
        const topped = reducer(game, { type: 'topUp', fresh });
        expect(topped.hand).toHaveLength(HAND_SIZE + 3);
        expect(reducer(topped, { type: 'topUp', fresh })).toBe(topped);
    });

    it('lists every card seen, the unfinished one too', () => {
        const game = reducer(
            reducer(playing(), { type: 'marks', marks: ['hit', 'pass'], pardons: [] }),
            { type: 'close' },
        );
        expect(game.phase).toBe('review');
        expect(game.review).toEqual(['hit', 'pass', 'pass']);
    });

    it('takes corrections in order, and only for the cards there are', () => {
        const game = reducer(playing(), { type: 'close' });
        const fixed = reducer(game, { type: 'review', outcomes: ['hit'], rev: 2 });
        expect(fixed.review).toEqual(['hit']);
        expect(reducer(fixed, { type: 'review', outcomes: ['buzz'], rev: 1 })).toBe(fixed);
        expect(reducer(fixed, { type: 'review', outcomes: ['hit', 'hit'] })).toBe(fixed);
        expect(reducer(fixed, { type: 'review', outcomes: ['buzz'] }).review).toEqual(['buzz']);
        expect(nextOutcome(nextOutcome(nextOutcome('hit')))).toBe('hit');
    });
});

describe('the game', () => {
    it('alternates teams, rotates describers and keeps the cards that never left the host', () => {
        let game = start();
        const order = [game.describer.seat];
        for (let i = 2; i <= 5; i++) {
            // One hit, the card on show and the ones ahead of it.
            const kept = game.hand.slice(2 + CARDS_AHEAD);
            game = turnOf(game, hits(1), `n${i}`);
            expect(game.hand.slice(0, kept.length)).toEqual(kept);
            expect(game.hand).toHaveLength(HAND_SIZE);
            order.push(game.describer.seat);
        }
        expect(order).toEqual([1, 2, 3, 4, 1]);
        expect(game.scores).toEqual([2, 2]);
        expect(game.round).toBe(3);
    });

    it('gives the turn to a teammate when the describer is not there', () => {
        const before = start();
        const fresh = CARDS.slice(HAND_SIZE, HAND_SIZE + cardsWanted(before));
        const skipped = reducer(before, { type: 'skip', nonce: 'other', fresh });
        const held = dealtCards(before);
        expect(skipped.hand).toHaveLength(HAND_SIZE);
        // The one skipped is guessing now, and had these on their phone.
        expect(skipped.hand.filter((card) => held.includes(card))).toEqual([]);
        expect(skipped.describer.seat).toBe(3);
        expect(skipped.activeTeam).toBe(0);
        expect(skipped.round).toBe(1);
        expect(skipped.turn).toBe(2);
        expect(skipped.nonce).toBe('other');
    });

    it('never goes below zero', () => {
        expect(turnOf(start(), ['buzz', 'buzz'], 'n2').scores).toEqual([0, 0]);
    });

    it('ends after the last round, with both teams having described the same', () => {
        let game = turnOf(start({ rounds: 1 }), hits(3), 'n2');
        expect(game.phase).toBe('ready');
        game = turnOf(game, hits(1), 'n3');
        expect(game.phase).toBe('final');
        expect(winnerOf(game.scores)).toBe(0);
        expect(bestDescribers(game)).toEqual({ names: ['J1'], hits: 3 });
    });

    it('lets the second team answer when the first reaches the score', () => {
        const game = turnOf(start({ points: 5 }), hits(5), 'n2');
        expect(game.phase).toBe('ready');
        expect(turnOf(game, hits(6), 'n3').scores).toEqual([5, 6]);
        expect(turnOf(game, hits(6), 'n3').phase).toBe('final');
    });

    it('plays one more round on a tie, and only one', () => {
        let game = turnOf(turnOf(start({ rounds: 1 }), hits(2), 'n2'), hits(2), 'n3');
        expect(game.tieBreak).toBe(true);
        expect(game.phase).toBe('ready');
        game = turnOf(turnOf(game, hits(1), 'n4'), hits(1), 'n5');
        expect(game.phase).toBe('final');
        expect(winnerOf(game.scores)).toBeNull();
    });

    it('keeps teams, cards and channels for a rematch', () => {
        const over = turnOf(turnOf(start({ rounds: 1 }), hits(2), 'n2'), hits(1), 'n3');
        const again = reducer(over, { type: 'restart' });
        expect(again.phase).toBe('setup');
        expect(again.teams).toEqual(PAIRS);
        expect(again.turn).toBe(over.turn);
        expect(again.hand).toEqual(over.hand);
        expect(again.scores).toEqual([0, 0]);
    });

    it('never shares a channel between phases', () => {
        const steps = [1, 2, 3].flatMap((turn) =>
            (['ready', 'play', 'review'] as const).map((phase) => stepOf(turn, phase)),
        );
        expect(new Set(steps).size).toBe(steps.length);
    });
});

describe('what phones send', () => {
    it('is read when it is well made and from this turn', () => {
        expect(readGo({ kind: 'go', nonce: 'n' }, 'n')).toBe(true);
        const marks = { kind: 'marks', nonce: 'n', marks: ['hit', null], pardons: [0, 1] };
        expect(readMarks(marks, 'n')).toEqual(marks);
        const buzzes = [{ card: 1, attempt: 0 }];
        expect(readBuzzes({ kind: 'buzz', nonce: 'n', buzzes }, 'n')).toEqual(buzzes);
        const review = { kind: 'review', nonce: 'n', rev: 1, outcomes: ['buzz'], done: true };
        expect(readReview(review, 'n')).toEqual(review);
    });

    it('is ignored otherwise', () => {
        expect(readGo({ kind: 'go', nonce: 'old' }, 'n')).toBe(false);
        expect(readGo(null, 'n')).toBe(false);
        for (const marks of ['hit', ['buzz'], [1], Array.from({ length: 999 }, () => 'hit')]) {
            expect(readMarks({ kind: 'marks', nonce: 'n', marks, pardons: [] }, 'n')).toBeNull();
        }
        expect(
            readBuzzes({ kind: 'buzz', nonce: 'n', buzzes: [{ card: -1, attempt: 0 }] }, 'n'),
        ).toEqual([]);
        expect(readBuzzes({ kind: 'go', nonce: 'n' }, 'n')).toEqual([]);
        expect(
            readReview({ kind: 'review', nonce: 'n', rev: 1.5, outcomes: ['hit'] }, 'n'),
        ).toBeNull();
    });
});

describe('after a reload', () => {
    const stored = (game: Game): unknown => JSON.parse(JSON.stringify(game));

    it('comes back in every phase', () => {
        const review = reducer(playing(), { type: 'close' });
        const final = turnOf(turnOf(start({ rounds: 1 }), hits(2), 'n2'), hits(1), 'n3');
        const marked = reducer(playing(), { type: 'marks', marks: ['hit'], pardons: [] });
        for (const game of [createGame(table(4)), start(), marked, review, final]) {
            expect(reviveGame(stored(game))).toEqual(game);
        }
    });

    it('does not trust what does not add up', () => {
        const game = playing();
        for (const broken of [
            null,
            'x',
            {},
            { ...game, phase: 'dance' },
            { ...game, endsAt: null },
            { ...game, hand: [] },
            { ...game, hand: [{ word: 'Sola' }] },
            { ...game, teams: { 1: 0 } },
            { ...game, describer: { seat: 99, name: 'Nadie' } },
            { ...game, scores: [1] },
            { ...game, plays: [{ mark: 'maybe' }] },
            { ...game, phase: 'review', endsAt: null, review: [] },
        ]) {
            expect(reviveGame(broken)).toBeNull();
        }
    });

    it('knows what comes next without having to play it', () => {
        expect(afterTurn(reducer(playing(), { type: 'close' }))).toEqual({
            round: 1,
            team: 1,
            tieBreak: false,
        });
    });
});
