/**
 * Spyfall ("¿Dónde está el espía?") domain, on the live channel.
 *
 * A hand: everybody gets a place and who they are there, except the spy, who only knows they are
 * the spy. The questions happen out loud; the game keeps the clock and settles the four ways a hand
 * can end:
 *
 *  - an accusation the rest of the table backs (each player has one, and it stops the clock);
 *  - the spy stopping the clock to name the place;
 *  - the vote when the time is up, where a tie lets the spy go;
 *  - in any of the votes, the table condemning somebody innocent, which is the spy's best day.
 *
 * Everything here is pure: the reducer never rolls dice or looks at a clock. Randomness arrives
 * inside the actions as a `Deal`, and the time as `now`, in `serverNow()` time.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { tally } from '../_shared/live/tally';
import type { Place } from './content';
import { OFF, SETTING } from './manifest';

/** `cards`: everyone reads theirs, no clock yet. `guess`: the spy has stopped it to name the place. */
export type Phase = 'cards' | 'talk' | 'accuse' | 'vote' | 'guess' | 'reveal' | 'final';

export const TWO_SPIES_FROM = 8;

export const POINTS = {
    /** Each player of the table when the spy falls, and whoever made the accusation. */
    table: 1,
    accuser: 2,
    /** Nobody condemned. */
    escaped: 2,
    /** The place named, or somebody innocent condemned. */
    triumph: 4,
} as const;

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    /** Length of a hand, or 0 to play without a clock. */
    minutes: number;
    /** Null = until the host says so. */
    hands: number | null;
    /** How many places are on the list. */
    places: number;
    twoSpies: boolean;
}

export const DEFAULT_RULES: Rules = { minutes: 8, hands: 3, places: 24, twoSpies: true };

export const rulesFrom = (settings: {
    choice: (id: string) => string;
    flag: (id: string) => boolean;
}): Rules => {
    const minutes = settings.choice(SETTING.minutes);
    const hands = settings.choice(SETTING.hands);
    return {
        minutes: minutes === OFF ? 0 : Number(minutes),
        hands: hands === OFF ? null : Number(hands),
        places: Number(settings.choice(SETTING.places)),
        twoSpies: settings.flag(SETTING.twoSpies),
    };
};

/** The random part of a hand, rolled by the host and handed to the reducer. */
export interface Deal {
    /** Identifies the hand: every phone's card and every nonce derive from it. */
    hand: string;
    place: string;
    /** The list everybody sees, in alphabetical order. The real one is always in it. */
    pool: string[];
    spies: number[];
    /** By seat, for everybody but the spies. */
    roles: Record<number, string>;
    /** Who asks first. */
    asker: number;
}

/** What each phone receives, and nobody else's phone does. */
export type Secret =
    { hand: string; spy: true } | { hand: string; spy: false; place: string; role: string };

export interface Accusation {
    accuser: number;
    accused: number;
}

/** An accusation that failed: the table gets to see who was not convinced. */
export interface Acquittal extends Accusation {
    doubters: number[];
}

/** Why a hand ended. `seat` is whoever was condemned; `guess`, the place the spy named. */
export type Ending =
    | { why: 'accused'; accuser: number; seat: number }
    | { why: 'voted'; seat: number }
    | { why: 'escaped' }
    | { why: 'guessed'; seat: number; guess: string }
    | { why: 'missed'; seat: number; guess: string | null };

export type Winner = 'table' | 'spies';

export interface HandResult {
    winner: Winner;
    ending: Ending;
    gained: Record<number, number>;
}

export interface Game {
    phase: Phase;
    rules: Rules;
    players: LivePlayer[];
    /** Hands dealt in this session. Never resets, not even on a rematch: it names the channels. */
    deals: number;
    /** 1-based within the current game. */
    round: number;
    /** Changes with every phase of the hand, so an answer to an earlier one is never believed. */
    step: number;
    deal: Deal;
    /** When the time runs out, or null while the clock is stopped or there is none. */
    endsAt: number | null;
    /** What the clock had left when it stopped. */
    remainingMs: number;
    /** Seats that have used their accusation. */
    spent: number[];
    accusation: Accusation | null;
    acquittal: Acquittal | null;
    /** The spy who stopped the clock. */
    guesser: number | null;
    result: HandResult | null;
    scores: Record<number, number>;
}

export type Action =
    | { type: 'begin'; now: number }
    | { type: 'accuse'; accuser: number; accused: number; now: number }
    | { type: 'closeAccusation'; votes: Record<number, boolean>; now: number }
    | { type: 'stop'; seat: number; now: number }
    | { type: 'guess'; place: string | null }
    | { type: 'timeUp'; now: number }
    | { type: 'callVote' }
    | { type: 'closeVote'; votes: Record<number, number> }
    | { type: 'next'; deal: Deal }
    | { type: 'redeal'; deal: Deal }
    | { type: 'end' }
    | { type: 'restart'; deal: Deal };

const handMs = (rules: Rules): number => rules.minutes * 60_000;

const dealHand = (game: Omit<Game, HandField>, deal: Deal): Game => ({
    ...game,
    phase: 'cards',
    deals: game.deals + 1,
    step: 0,
    deal,
    endsAt: null,
    remainingMs: handMs(game.rules),
    spent: [],
    accusation: null,
    acquittal: null,
    guesser: null,
    result: null,
});
type HandField =
    | 'phase'
    | 'step'
    | 'deal'
    | 'endsAt'
    | 'remainingMs'
    | 'spent'
    | 'accusation'
    | 'acquittal'
    | 'guesser'
    | 'result';

export const createGame = (players: LivePlayer[], rules: Rules, deal: Deal): Game =>
    dealHand({ rules, players, deals: 0, round: 1, scores: {} }, deal);

export const spyCount = (playerCount: number, twoSpies: boolean): number =>
    twoSpies && playerCount >= TWO_SPIES_FROM ? 2 : 1;

export const nonceOf = ({ deal, step }: Pick<Game, 'deal' | 'step'>): string =>
    `${deal.hand}-${step}`;

/** Everyone but the accused, the accuser included. */
export const jurorsOf = <P extends LivePlayer>(players: P[], accusation: Accusation): P[] =>
    players.filter((player) => player.seat !== accusation.accused);

/**
 * The accuser's yes goes without saying. With two spies one «no» is forgiven, or the other spy
 * could block every accusation. If the host stops waiting, whoever did not answer does not count,
 * but it still takes more than half the table.
 */
export const isCondemned = (
    jurors: number,
    votes: Record<number, boolean>,
    spies: number,
): boolean => {
    const cast = Object.values(votes);
    const noes = cast.filter((yes) => !yes).length;
    return noes < spies && (cast.length - noes) * 2 > jurors;
};

const settle = (game: Game, winner: Winner, ending: Ending): Game => {
    const { players, deal } = game;
    const gained: Record<number, number> = {};
    for (const { seat } of players) {
        if (deal.spies.includes(seat) !== (winner === 'spies')) gained[seat] = 0;
        else if (winner === 'spies') {
            gained[seat] = ending.why === 'escaped' ? POINTS.escaped : POINTS.triumph;
        } else {
            gained[seat] =
                ending.why === 'accused' && ending.accuser === seat ? POINTS.accuser : POINTS.table;
        }
    }
    return {
        ...game,
        phase: 'reveal',
        step: game.step + 1,
        endsAt: null,
        accusation: null,
        result: { winner, ending, gained },
        scores: Object.fromEntries(
            players.map(({ seat }) => [seat, (game.scores[seat] ?? 0) + gained[seat]]),
        ),
    };
};

/** Stop the clock and move to `phase`. */
const pause = (game: Game, phase: Phase, now: number): Game => ({
    ...game,
    phase,
    step: game.step + 1,
    endsAt: null,
    remainingMs: game.endsAt === null ? game.remainingMs : Math.max(0, game.endsAt - now),
    acquittal: null,
});

const openVote = (game: Game): Game => ({
    ...game,
    phase: 'vote',
    step: game.step + 1,
    endsAt: null,
    remainingMs: 0,
    acquittal: null,
});

const isSeated = (game: Game, seat: number): boolean =>
    game.players.some((player) => player.seat === seat);

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'begin':
            if (game.phase !== 'cards') return game;
            return {
                ...game,
                phase: 'talk',
                step: game.step + 1,
                endsAt: game.rules.minutes > 0 ? action.now + game.remainingMs : null,
            };
        case 'accuse': {
            const { accuser, accused, now } = action;
            if (game.phase !== 'talk' || accuser === accused) return game;
            if (!isSeated(game, accuser) || !isSeated(game, accused)) return game;
            if (game.spent.includes(accuser)) return game;
            return {
                ...pause(game, 'accuse', now),
                spent: [...game.spent, accuser],
                accusation: { accuser, accused },
            };
        }
        case 'closeAccusation': {
            if (game.phase !== 'accuse' || !game.accusation) return game;
            const { accuser, accused } = game.accusation;
            const jurors = jurorsOf(game.players, game.accusation);
            const votes = Object.fromEntries(
                jurors.flatMap(({ seat }): [number, boolean][] => {
                    const vote = seat === accuser ? true : action.votes[seat];
                    return vote === undefined ? [] : [[seat, vote]];
                }),
            );
            if (isCondemned(jurors.length, votes, game.deal.spies.length)) {
                return settle(game, game.deal.spies.includes(accused) ? 'table' : 'spies', {
                    why: 'accused',
                    accuser,
                    seat: accused,
                });
            }
            return {
                ...game,
                phase: 'talk',
                step: game.step + 1,
                endsAt: game.rules.minutes > 0 ? action.now + game.remainingMs : null,
                accusation: null,
                acquittal: {
                    accuser,
                    accused,
                    doubters: jurors
                        .map(({ seat }) => seat)
                        .filter((seat) => votes[seat] === false),
                },
            };
        }
        case 'stop':
            if (game.phase !== 'talk' || !game.deal.spies.includes(action.seat)) return game;
            return { ...pause(game, 'guess', action.now), guesser: action.seat };
        case 'guess': {
            const { guesser, deal } = game;
            const { place } = action;
            if (game.phase !== 'guess' || guesser === null) return game;
            if (place !== null && !deal.pool.includes(place)) return game;
            return place === deal.place
                ? settle(game, 'spies', { why: 'guessed', seat: guesser, guess: place })
                : settle(game, 'table', { why: 'missed', seat: guesser, guess: place });
        }
        case 'timeUp':
            if (game.phase !== 'talk' || game.endsAt === null || action.now < game.endsAt) {
                return game;
            }
            return openVote(game);
        case 'callVote':
            return game.phase === 'talk' ? openVote(game) : game;
        case 'closeVote': {
            if (game.phase !== 'vote') return game;
            const { leaders } = tally(action.votes);
            const [first] = leaders;
            // Between two spies there is nothing to untie: the table had them both.
            const caught =
                leaders.length > 0 && leaders.every((seat) => game.deal.spies.includes(seat));
            if (caught) return settle(game, 'table', { why: 'voted', seat: first });
            return leaders.length === 1
                ? settle(game, 'spies', { why: 'voted', seat: first })
                : settle(game, 'spies', { why: 'escaped' });
        }
        case 'next':
            if (game.phase !== 'reveal') return game;
            if (isLastHand(game)) return { ...game, phase: 'final' };
            return dealHand({ ...game, round: game.round + 1 }, action.deal);
        case 'redeal':
            // Somebody said the place out loud, or left. The hand never happened.
            return game.phase === 'reveal' || game.phase === 'final'
                ? game
                : dealHand(game, action.deal);
        case 'end':
            return game.phase === 'reveal' ? { ...game, phase: 'final' } : game;
        case 'restart':
            if (game.phase !== 'final') return game;
            return dealHand({ ...game, round: 1, scores: {} }, action.deal);
    }
};

export const isLastHand = (game: Pick<Game, 'round' | 'rules'>): boolean =>
    game.rules.hands !== null && game.round >= game.rules.hands;

/* ------------------------------------------------------------------ wire format */

/** `ready`: has read the card. `stop`: the spy knows where we are. */
export type PhoneInput =
    | { nonce: string; kind: 'ready' }
    | { nonce: string; kind: 'accuse'; seat: number }
    | { nonce: string; kind: 'stop' }
    | { nonce: string; kind: 'verdict'; yes: boolean }
    | { nonce: string; kind: 'vote'; seat: number }
    | { nonce: string; kind: 'guess'; place: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;

/** Phones are untrusted: shape, and that it answers THIS step. Who may say it is the engine's. */
export const readInput = (value: unknown, nonce: string): PhoneInput | null => {
    if (!isRecord(value) || value.nonce !== nonce) return null;
    const { kind, seat, yes, place } = value;
    switch (kind) {
        case 'ready':
        case 'stop':
            return { nonce, kind };
        case 'accuse':
        case 'vote':
            return isCount(seat) ? { nonce, kind, seat } : null;
        case 'verdict':
            return typeof yes === 'boolean' ? { nonce, kind, yes } : null;
        case 'guess':
            return typeof place === 'string' ? { nonce, kind, place } : null;
        default:
            return null;
    }
};

/** Everything the phones have said in the current step, sorted by what it means. */
export interface Answers {
    ready: number[];
    accusation: Accusation | null;
    stop: number | null;
    verdicts: Record<number, boolean>;
    votes: Record<number, number>;
    guess: string | null;
}

/** Keep only what each seat is allowed to say in this phase. */
export const readAnswers = (game: Game, inputs: Record<number, unknown>): Answers => {
    const answers: Answers = {
        ready: [],
        accusation: null,
        stop: null,
        verdicts: {},
        votes: {},
        guess: null,
    };
    const nonce = nonceOf(game);
    const { phase, accusation, deal } = game;
    for (const { seat } of game.players) {
        const input = readInput(inputs[seat], nonce);
        if (!input) continue;
        if (phase === 'cards' && input.kind === 'ready') answers.ready.push(seat);
        if (phase === 'talk') {
            if (input.kind === 'stop' && deal.spies.includes(seat)) answers.stop ??= seat;
            if (
                input.kind === 'accuse' &&
                input.seat !== seat &&
                isSeated(game, input.seat) &&
                !game.spent.includes(seat)
            ) {
                answers.accusation ??= { accuser: seat, accused: input.seat };
            }
        }
        if (
            phase === 'accuse' &&
            input.kind === 'verdict' &&
            seat !== accusation?.accuser &&
            seat !== accusation?.accused
        ) {
            answers.verdicts[seat] = input.yes;
        }
        if (
            phase === 'vote' &&
            input.kind === 'vote' &&
            input.seat !== seat &&
            isSeated(game, input.seat)
        ) {
            answers.votes[seat] = input.seat;
        }
        if (
            phase === 'guess' &&
            input.kind === 'guess' &&
            seat === game.guesser &&
            deal.pool.includes(input.place)
        ) {
            answers.guess = input.place;
        }
    }
    return answers;
};

/** What everybody may see. Who is who joins it only at `reveal`. */
export interface SpyfallState {
    phase: Phase;
    players: LivePlayer[];
    round: number;
    totalRounds: number | null;
    /** Where phones send their answers and find their card. */
    channel: number;
    hand: string;
    nonce: string;
    pool: string[];
    spyCount: number;
    asker: number;
    endsAt: number | null;
    /** Full length of the hand, or 0 without a clock. */
    totalMs: number;
    remainingMs: number;
    spent: number[];
    /** Seats that have answered what this phase asks. */
    ready: number[];
    accusation: Accusation | null;
    acquittal: Acquittal | null;
    guesser: number | null;
    /** Only at `reveal`. */
    truth: { place: string; spies: number[]; roles: Record<number, string> } | null;
    result: HandResult | null;
    scores: Record<number, number>;
}

/** The public half of the game. Nothing here may tell the spy from the rest before the reveal. */
export const publicStateOf = (game: Game, channel: number, answers: Answers): SpyfallState => {
    const { phase, deal, rules, accusation } = game;
    const answered: Partial<Record<Phase, number[]>> = {
        cards: answers.ready,
        // The accuser has spoken already.
        accuse: accusation
            ? [accusation.accuser, ...Object.keys(answers.verdicts).map(Number)]
            : [],
        vote: Object.keys(answers.votes).map(Number),
    };
    const revealed = phase === 'reveal';
    return {
        phase,
        players: game.players,
        round: game.round,
        totalRounds: rules.hands,
        channel,
        hand: deal.hand,
        nonce: nonceOf(game),
        pool: deal.pool,
        spyCount: deal.spies.length,
        asker: deal.asker,
        endsAt: game.endsAt,
        totalMs: handMs(rules),
        remainingMs: game.remainingMs,
        spent: game.spent,
        ready: answered[phase] ?? [],
        accusation,
        acquittal: game.acquittal,
        guesser: game.guesser,
        truth: revealed ? { place: deal.place, spies: deal.spies, roles: deal.roles } : null,
        result: revealed ? game.result : null,
        scores: game.scores,
    };
};

export const secretsOf = ({ players, deal }: Pick<Game, 'players' | 'deal'>) =>
    Object.fromEntries(
        players.map(({ seat }): [number, Secret] => [
            seat,
            deal.spies.includes(seat)
                ? { hand: deal.hand, spy: true }
                : { hand: deal.hand, spy: false, place: deal.place, role: deal.roles[seat] ?? '' },
        ]),
    );

export interface Standing {
    id: number;
    name: string;
    score: number;
}

export const standings = (game: Pick<Game, 'players' | 'scores'>): Standing[] =>
    game.players
        .map(({ seat, name }) => ({ id: seat, name, score: game.scores[seat] ?? 0 }))
        .sort((a, b) => b.score - a.score || a.id - b.id);

/** Everyone sharing first place, or nobody while there are no points to win with. */
export const leadersOf = (board: Standing[]): Standing[] =>
    board.filter((line) => line.score > 0 && line.score === board[0].score);

/** 1-based rank where equal scores share the place; 0 for whoever is not on the board. */
export const rankOf = (board: Standing[], id: number): number => {
    const mine = board.find((line) => line.id === id);
    return mine ? board.filter((line) => line.score > mine.score).length + 1 : 0;
};

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['cards', 'talk', 'accuse', 'vote', 'guess', 'reveal', 'final'];
const isPhase = (value: unknown): value is Phase => PHASES.some((phase) => phase === value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isListOf = <T>(value: unknown, accepts: (item: unknown) => item is T): value is T[] =>
    Array.isArray(value) && value.every(accepts);

/** `{ [seat]: V }`, or null when any entry is off. */
const readRecord = <V>(
    value: unknown,
    accepts: (entry: unknown) => entry is V,
): Record<number, V> | null => {
    if (!isRecord(value)) return null;
    const out: Record<number, V> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (!isCount(Number(key)) || !accepts(entry)) return null;
        out[Number(key)] = entry;
    }
    return out;
};

const readRules = (value: unknown): Rules | null =>
    isRecord(value) &&
    isCount(value.minutes) &&
    (value.hands === null || (isCount(value.hands) && value.hands > 0)) &&
    isCount(value.places) &&
    value.places > 0 &&
    typeof value.twoSpies === 'boolean'
        ? {
              minutes: value.minutes,
              hands: value.hands,
              places: value.places,
              twoSpies: value.twoSpies,
          }
        : null;

const readDeal = (value: unknown, seats: number[]): Deal | null => {
    if (!isRecord(value)) return null;
    const { hand, place, pool, spies, asker } = value;
    const roles = readRecord(value.roles, isText);
    if (!isText(hand) || !isText(place) || !isListOf(pool, isText) || !pool.includes(place)) {
        return null;
    }
    if (!isListOf(spies, isCount) || spies.length === 0 || !roles) return null;
    if (!spies.every((seat) => seats.includes(seat))) return null;
    if (!isCount(asker) || !seats.includes(asker)) return null;
    // A player with neither a role nor the spy's card would have nothing to look at.
    if (!seats.every((seat) => spies.includes(seat) || roles[seat] !== undefined)) return null;
    return { hand, place, pool, spies, roles, asker };
};

const readAccusation = (value: unknown, seats: number[]): Accusation | null =>
    isRecord(value) &&
    isCount(value.accuser) &&
    isCount(value.accused) &&
    seats.includes(value.accuser) &&
    seats.includes(value.accused)
        ? { accuser: value.accuser, accused: value.accused }
        : null;

const readAcquittal = (value: unknown, seats: number[]): Acquittal | null => {
    const accusation = readAccusation(value, seats);
    return accusation && isRecord(value) && isListOf(value.doubters, isCount)
        ? { ...accusation, doubters: value.doubters }
        : null;
};

const readEnding = (value: unknown, seats: number[]): Ending | null => {
    if (!isRecord(value)) return null;
    const { why, seat, accuser, guess } = value;
    if (why === 'escaped') return { why };
    if (!isCount(seat) || !seats.includes(seat)) return null;
    switch (why) {
        case 'accused':
            return isCount(accuser) && seats.includes(accuser) ? { why, accuser, seat } : null;
        case 'voted':
            return { why, seat };
        case 'guessed':
            return isText(guess) ? { why, seat, guess } : null;
        case 'missed':
            return guess === null || isText(guess) ? { why, seat, guess } : null;
        default:
            return null;
    }
};

const readResult = (value: unknown, seats: number[]): HandResult | null => {
    if (!isRecord(value)) return null;
    const { winner } = value;
    const ending = readEnding(value.ending, seats);
    const gained = readRecord(value.gained, isCount);
    return ending && gained && (winner === 'table' || winner === 'spies')
        ? { winner, ending, gained }
        : null;
};

/**
 * Rebuild a game from this device's storage, or null if any of it doesn't add up: starting again
 * is a nuisance, but a screen that crashes on every reload is worse.
 */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw) || !isPhase(raw.phase)) return null;
    const { phase, players, deals, round, step, endsAt, remainingMs, spent } = raw;
    if (!isListOf(players, isLivePlayer) || players.length === 0) return null;
    const seats = players.map((player) => player.seat);
    const rules = readRules(raw.rules);
    const deal = readDeal(raw.deal, seats);
    const scores = readRecord(raw.scores, isCount);
    if (!rules || !deal || !scores) return null;
    if (!isCount(deals) || deals < 1 || !isCount(round) || !isCount(step)) return null;
    if (endsAt !== null && typeof endsAt !== 'number') return null;
    if (typeof remainingMs !== 'number' || remainingMs < 0) return null;
    if (!isListOf(spent, isCount)) return null;

    const accusation = readAccusation(raw.accusation, seats);
    const guesser = isCount(raw.guesser) && deal.spies.includes(raw.guesser) ? raw.guesser : null;
    const result = readResult(raw.result, seats);
    // What each phase can't do without.
    if (phase === 'talk' && rules.minutes > 0 && endsAt === null) return null;
    if (phase === 'accuse' && !accusation) return null;
    if (phase === 'guess' && guesser === null) return null;
    if (phase === 'reveal' && !result) return null;

    return {
        phase,
        rules,
        players,
        deals,
        round,
        step,
        deal,
        endsAt,
        remainingMs,
        spent,
        accusation,
        acquittal: readAcquittal(raw.acquittal, seats),
        guesser,
        result,
        scores,
    };
};

/* ------------------------------------------------------------------ dice */

const shuffle = <T>(items: readonly T[]): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

/** A hand's dice, over the place the deck has just given and the rest of the places in play. */
export const rollDeal = ({
    place,
    places,
    players,
    rules,
}: {
    place: Place;
    places: readonly Place[];
    players: LivePlayer[];
    rules: Rules;
}): Deal => {
    const seats = shuffle(players.map((player) => player.seat));
    const spies = seats.slice(0, spyCount(players.length, rules.twoSpies));
    const roles = shuffle(place.roles);
    const others = shuffle(places.map(({ name }) => name).filter((name) => name !== place.name));
    return {
        hand: Math.random().toString(36).slice(2, 10),
        place: place.name,
        pool: [place.name, ...others.slice(0, rules.places - 1)].sort((a, b) =>
            a.localeCompare(b, 'es'),
        ),
        spies,
        // More players than roles share them; two of a kind can still tell each other apart.
        roles: Object.fromEntries(
            seats
                .slice(spies.length)
                .map((seat, index) => [seat, roles[index % roles.length]] as const),
        ),
        asker: shuffle(seats)[0],
    };
};
