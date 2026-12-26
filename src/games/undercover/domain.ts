/**
 * Impostor («Undercover») domain, on the live channel.
 *
 * Everybody gets a word and nearly all of them the same one; an impostor's is a similar one, and
 * nothing tells them so. A round: each player describes their word in turn, out loud; then the
 * phones vote someone out and the table learns what that player was. A tie is voted again among
 * the tied, once. Mr. White, who has no word, may still win on the way out by naming the
 * civilians'. Hands follow one another on the same scoreboard.
 *
 * Everything here is pure: chance arrives inside the actions, as a `Deal` and a speaking order.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { tally } from '../_shared/live/tally';
import { AUTO, SETTING } from './manifest';

/** Two similar-but-different words. Which side the civilians get is decided at the deal. */
export type WordPair = readonly [string, string];

/** Longest word a card can show, and longest guess a phone can send. */
export const MAX_WORD_LENGTH = 60;

/** Fewest players for a Mr. White: below this, one infiltrator is already the most a table takes. */
export const MIN_PLAYERS_FOR_MR_WHITE = 5;

export type Role = 'civilian' | 'impostor' | 'white';
export type Phase = 'deal' | 'describe' | 'vote' | 'reveal' | 'guess' | 'verdict' | 'end';
export type Winner = 'civilians' | 'impostors' | 'white';

/** What a win is worth. The fewer you are, the more it pays. */
export const POINTS: Record<Role, number> = { civilian: 2, impostor: 4, white: 5 };

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    /** Null = depends on how many are playing. */
    impostors: number | null;
    mrWhite: boolean;
    /** Everybody sees who votes for whom, as it happens. */
    openVote: boolean;
}

export const DEFAULT_RULES: Rules = { impostors: null, mrWhite: false, openVote: false };

export const rulesFrom = (settings: {
    choice: (id: string) => string;
    flag: (id: string) => boolean;
}): Rules => {
    const impostors = settings.choice(SETTING.impostors);
    return {
        impostors: impostors === AUTO ? null : Number(impostors),
        mrWhite: settings.flag(SETTING.mrWhite),
        openVote: settings.flag(SETTING.openVote),
    };
};

/** The random part of a hand, rolled by the host. */
export interface Deal {
    /** Identifies the hand; every nonce starts with it. */
    id: string;
    civilian: string;
    impostor: string;
    roles: Record<number, Role>;
}

export interface Guess {
    text: string;
    hit: boolean;
}

export interface Game {
    phase: Phase;
    rules: Rules;
    players: LivePlayer[];
    deal: Deal;
    /** Never resets within a session: it names the channel of the hand. */
    hand: number;
    /** Moves with every change of phase or turn within the hand. */
    step: number;
    round: number;
    /** Who speaks this round, first to last, and who is on. */
    order: number[];
    turn: number;
    /** Voted out, first to last. */
    out: number[];
    /** Who can be voted for: everybody left, or the tied. */
    candidates: number[];
    runoff: boolean;
    /** The ballot that has just been closed. */
    votes: Record<number, number>;
    /** Who it sent out, or null when it sent nobody. */
    accused: number | null;
    guess: Guess | null;
    winner: Winner | null;
    /** Points from this hand, and from all of them. */
    gained: Record<number, number>;
    scores: Record<number, number>;
}

export type Action =
    | { type: 'begin' }
    | { type: 'spoke'; seat: number }
    | { type: 'closeVote'; nonce: string; votes: Record<number, number> }
    /** Mr. White's word. Blank when he gives up. */
    | { type: 'guess'; text: string }
    /** The table knows better than the comparison: turn its verdict round. */
    | { type: 'overrule' }
    | { type: 'next'; order: number[] }
    | { type: 'deal'; deal: Deal; order: number[] };

/* ------------------------------------------------------------------ chance */

const randomInt = (below: number): number => Math.floor(Math.random() * below);

const shuffle = <T>(items: T[]): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

/**
 * How many infiltrators a table of `count` gets. Civilians always outnumber them, Mr. White
 * included, whatever the host asked for: otherwise the impostors win by simply raising a hand.
 */
export const planInfiltrators = (
    count: number,
    { impostors, mrWhite }: Pick<Rules, 'impostors' | 'mrWhite'>,
): { impostors: number; mrWhite: boolean } => {
    const hasMrWhite = mrWhite && count >= MIN_PLAYERS_FOR_MR_WHITE;
    const most = Math.max(1, Math.floor((count - 1) / 2) - (hasMrWhite ? 1 : 0));
    const wanted = impostors ?? (count < 7 ? 1 : 2);
    return { impostors: Math.min(most, Math.max(1, wanted)), mrWhite: hasMrWhite };
};

/** A random side of the pair to the civilians, the other to the impostors, and who is who. */
export const rollDeal = (players: LivePlayer[], pair: WordPair, rules: Rules): Deal => {
    const plan = planInfiltrators(players.length, rules);
    const [civilian, impostor] = Math.random() < 0.5 ? pair : [pair[1], pair[0]];
    const roles: Record<number, Role> = {};
    shuffle(players).forEach(({ seat }, i) => {
        if (i < plan.impostors) roles[seat] = 'impostor';
        else roles[seat] = plan.mrWhite && i === plan.impostors ? 'white' : 'civilian';
    });
    const id = `${Date.now().toString(36)}${randomInt(36 ** 4).toString(36)}`;
    return { id, civilian, impostor, roles };
};

/** Mr. White never opens: with nothing heard yet, he could only give himself away. */
export const rollOrder = (seats: number[], roles: Record<number, Role>): number[] => {
    const order = shuffle(seats);
    if (order.length > 1 && roles[order[0]] === 'white') {
        const other = 1 + randomInt(order.length - 1);
        [order[0], order[other]] = [order[other], order[0]];
    }
    return order;
};

/* ------------------------------------------------------------------ rules */

export const seatsOf = (game: Pick<Game, 'players'>): number[] =>
    game.players.map((player) => player.seat);

/** Seats still in the hand. */
export const aliveIn = (game: Pick<Game, 'players' | 'out'>): number[] =>
    seatsOf(game).filter((seat) => !game.out.includes(seat));

/** Phones echo it, so an answer to an earlier turn, vote or hand is never believed. */
export const nonceOf = (game: Pick<Game, 'deal' | 'step'>): string =>
    `${game.deal.id}.${game.step}`;

const ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']);

/** What is left of a word once number is out of the way: «luz» and «luces» both give «luc». */
const stem = (word: string): string =>
    (word.length > 3 ? word.replace(/s$/, '').replace(/e$/, '') : word).replace(/z$/, 'c');

const essence = (text: string): string => {
    const words = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word.length > 0);
    const [first, ...rest] = words;
    const kept = first !== undefined && rest.length > 0 && ARTICLES.has(first) ? rest : words;
    return kept.map(stem).join(' ');
};

/** The same word whatever its case, accents, number or article. */
export const sameWord = (a: string, b: string): boolean =>
    essence(a).length > 0 && essence(a) === essence(b);

/** Who has won with the table as it stands, or null while there is a round left to play. */
export const winnerOf = (game: Pick<Game, 'players' | 'out' | 'deal' | 'guess'>): Winner | null => {
    if (game.guess?.hit) return 'white';
    const left = aliveIn(game).map((seat) => game.deal.roles[seat]);
    const infiltrators = left.filter((role) => role !== 'civilian').length;
    if (infiltrators === 0) return 'civilians';
    if (infiltrators < left.length - infiltrators) return null;
    return left.includes('impostor') ? 'impostors' : 'white';
};

/**
 * Civilians and impostors win as a team, whoever was voted out along the way. Mr. White only wins
 * by surviving or by guessing.
 */
const pointsFor = (game: Game, winner: Winner): Record<number, number> => {
    const alive = aliveIn(game);
    const gained: Record<number, number> = {};
    for (const seat of seatsOf(game)) {
        const role = game.deal.roles[seat];
        const wins =
            role === 'civilian'
                ? winner === 'civilians'
                : role === 'impostor'
                  ? winner === 'impostors'
                  : winner === 'white' || (winner === 'impostors' && alive.includes(seat));
        if (wins) gained[seat] = POINTS[role];
    }
    return gained;
};

const dealHand = (
    base: Pick<Game, 'rules' | 'players' | 'hand' | 'scores'>,
    deal: Deal,
    order: number[],
): Game => ({
    ...base,
    phase: 'deal',
    deal,
    hand: base.hand + 1,
    step: 0,
    round: 1,
    order,
    turn: 0,
    out: [],
    candidates: [],
    runoff: false,
    votes: {},
    accused: null,
    guess: null,
    winner: null,
    gained: {},
});

export const createGame = (
    players: LivePlayer[],
    rules: Rules,
    deal: Deal,
    order: number[],
): Game => dealHand({ rules, players, hand: 0, scores: {} }, deal, order);

const closeVote = (game: Game, votes: Record<number, number>): Game => {
    const { leaders } = tally(votes);
    const step = game.step + 1;
    if (leaders.length > 1 && !game.runoff) {
        return { ...game, step, runoff: true, candidates: leaders };
    }
    if (leaders.length !== 1) return { ...game, step, phase: 'reveal', votes, accused: null };
    const [accused] = leaders;
    return {
        ...game,
        step,
        phase: game.deal.roles[accused] === 'white' ? 'guess' : 'reveal',
        votes,
        accused,
        out: [...game.out, accused],
    };
};

export const reducer = (game: Game, action: Action): Game => {
    const step = game.step + 1;
    switch (action.type) {
        case 'begin':
            return game.phase === 'deal' ? { ...game, step, phase: 'describe' } : game;
        case 'spoke': {
            if (game.phase !== 'describe' || game.order[game.turn] !== action.seat) return game;
            if (game.turn + 1 < game.order.length) return { ...game, step, turn: game.turn + 1 };
            return { ...game, step, phase: 'vote', runoff: false, candidates: aliveIn(game) };
        }
        case 'closeVote':
            // The second vote is the same phase as the first: only the nonce tells them apart.
            return game.phase === 'vote' && action.nonce === nonceOf(game)
                ? closeVote(game, action.votes)
                : game;
        case 'guess': {
            if (game.phase !== 'guess') return game;
            const text = action.text.trim().slice(0, MAX_WORD_LENGTH);
            const guess = { text, hit: sameWord(text, game.deal.civilian) };
            return { ...game, step, phase: 'verdict', guess };
        }
        case 'overrule':
            if (game.phase !== 'verdict' || !game.guess) return game;
            return { ...game, guess: { ...game.guess, hit: !game.guess.hit } };
        case 'next': {
            if (game.phase !== 'reveal' && game.phase !== 'verdict') return game;
            const winner = winnerOf(game);
            if (winner) {
                const gained = pointsFor(game, winner);
                const scores = { ...game.scores };
                for (const seat of seatsOf(game)) {
                    scores[seat] = (scores[seat] ?? 0) + (gained[seat] ?? 0);
                }
                return { ...game, step, phase: 'end', winner, gained, scores };
            }
            return {
                ...game,
                step,
                phase: 'describe',
                round: game.round + 1,
                order: action.order,
                turn: 0,
                candidates: [],
                runoff: false,
                votes: {},
                accused: null,
                guess: null,
            };
        }
        case 'deal':
            return game.phase === 'end' ? dealHand(game, action.deal, action.order) : game;
    }
};

export interface Standing {
    seat: number;
    name: string;
    score: number;
}

/** The scoreboard, highest first. */
export const standings = (game: Pick<Game, 'players' | 'scores'>): Standing[] =>
    game.players
        .map((player) => ({ ...player, score: game.scores[player.seat] ?? 0 }))
        .sort((a, b) => b.score - a.score || a.seat - b.seat);

/* ------------------------------------------------------------------ what each screen gets */

/** Both words and everybody's role. */
export interface Truth {
    civilian: string;
    impostor: string;
    roles: Record<number, Role>;
}

/** What one phone receives through its private channel. */
export interface SeatSecret {
    /** `Deal.id` of the hand it belongs to. */
    deal: string;
    /** Null for Mr. White, the one player who has to know what he is. */
    word: string | null;
    /** Only for whoever is out: something to watch the rest of the hand with. */
    truth: Truth | null;
}

const truthOf = ({ deal }: Pick<Game, 'deal'>): Truth => ({
    civilian: deal.civilian,
    impostor: deal.impostor,
    roles: deal.roles,
});

export const secretFor = (game: Game, seat: number): SeatSecret => {
    const role = game.deal.roles[seat];
    // Mr. White is out from the vote, but until his guess is settled the word is still worth a win.
    const stillGuessing =
        seat === game.accused && (game.phase === 'guess' || game.phase === 'verdict');
    return {
        deal: game.deal.id,
        word:
            role === 'white' ? null : role === 'impostor' ? game.deal.impostor : game.deal.civilian,
        truth: game.out.includes(seat) && !stillGuessing ? truthOf(game) : null,
    };
};

export const secretsOf = (game: Game): Record<number, SeatSecret> =>
    Object.fromEntries(seatsOf(game).map((seat) => [seat, secretFor(game, seat)]));

/** What everybody may see. */
export interface ImpostorState {
    phase: Phase;
    players: LivePlayer[];
    /** `Deal.id`: says which secret goes with this hand. */
    deal: string;
    hand: number;
    round: number;
    nonce: string;
    /** Where phones send their answers and find their secret, for the whole hand. */
    channel: number;
    infiltrators: { impostors: number; mrWhite: boolean };
    order: number[];
    turn: number;
    /** Voted out, first to last, with what they turned out to be. */
    out: { seat: number; role: Role }[];
    candidates: number[];
    runoff: boolean;
    openVote: boolean;
    /** `deal`: who has looked at their word. `vote`: who has voted. */
    ready: number[];
    /** Who voted for whom. Always empty when the vote is secret. */
    votes: Record<number, number>;
    /** Votes per seat of the ballot just closed. */
    counts: Record<number, number>;
    accused: number | null;
    guess: Guess | null;
    /** `reveal` and `verdict`: that was the last round. */
    over: boolean;
    ending: { winner: Winner; truth: Truth; gained: Record<number, number> } | null;
    scores: Record<number, number>;
}

export const publicView = (
    game: Game,
    /** What the phones say right now. */
    live: { channel: number; seen: number[]; votes: Record<number, number> },
): ImpostorState => {
    const { phase, deal, rules } = game;
    const votes = phase === 'vote' ? live.votes : game.votes;
    return {
        phase,
        players: game.players,
        deal: deal.id,
        hand: game.hand,
        round: game.round,
        nonce: nonceOf(game),
        channel: live.channel,
        infiltrators: planInfiltrators(game.players.length, rules),
        order: game.order,
        turn: game.turn,
        out: game.out.map((seat) => ({ seat, role: deal.roles[seat] })),
        candidates: game.candidates,
        runoff: game.runoff,
        openVote: rules.openVote,
        ready:
            phase === 'deal'
                ? live.seen
                : phase === 'vote'
                  ? Object.keys(live.votes).map(Number)
                  : [],
        votes: rules.openVote ? votes : {},
        counts: phase === 'vote' ? {} : tally(game.votes).counts,
        accused: game.accused,
        guess: game.guess,
        over: (phase === 'reveal' || phase === 'verdict') && winnerOf(game) !== null,
        ending:
            phase === 'end' && game.winner
                ? { winner: game.winner, truth: truthOf(game), gained: game.gained }
                : null,
        scores: game.scores,
    };
};

/* ------------------------------------------------------------------ what phones send */

export type PhoneInput =
    | { nonce: string; seen: true }
    | { nonce: string; done: true }
    | { nonce: string; vote: number }
    | { nonce: string; guess: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

/** Phones are untrusted: every reader checks shape, range and that it belongs to THIS moment. */
export const readSeen = (value: unknown, nonce: string): boolean =>
    isRecord(value) && value.nonce === nonce && value.seen === true;

export const readDone = (value: unknown, nonce: string): boolean =>
    isRecord(value) && value.nonce === nonce && value.done === true;

export const readVote = (
    value: unknown,
    nonce: string,
    { voter, candidates }: { voter: number; candidates: number[] },
): number | null => {
    if (!isRecord(value) || value.nonce !== nonce || typeof value.vote !== 'number') return null;
    return value.vote !== voter && candidates.includes(value.vote) ? value.vote : null;
};

export const readGuess = (value: unknown, nonce: string): string | null =>
    isRecord(value) &&
    value.nonce === nonce &&
    typeof value.guess === 'string' &&
    value.guess.trim().length > 0
        ? value.guess.trim().slice(0, MAX_WORD_LENGTH)
        : null;

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['deal', 'describe', 'vote', 'reveal', 'guess', 'verdict', 'end'];
const ROLES: readonly Role[] = ['civilian', 'impostor', 'white'];
const WINNERS: readonly Winner[] = ['civilians', 'impostors', 'white'];

const oneOf = <T>(options: readonly T[], value: unknown): T | null =>
    options.find((option) => option === value) ?? null;

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;
const isWord = (value: unknown): value is string =>
    typeof value === 'string' && value.length > 0 && value.length <= MAX_WORD_LENGTH;

/** Distinct seats of this table, or null. */
const readSeats = (value: unknown, seats: number[]): number[] | null => {
    if (!Array.isArray(value)) return null;
    const read = value.filter((seat): seat is number => seats.includes(seat));
    return read.length === value.length && new Set(read).size === read.length ? read : null;
};

/** `{ [seat]: V }` with seats of this table only, or null when any entry is off. */
const readBySeat = <V>(
    value: unknown,
    seats: number[],
    read: (entry: unknown) => V | null,
): Record<number, V> | null => {
    if (!isRecord(value)) return null;
    const out: Record<number, V> = {};
    for (const [key, raw] of Object.entries(value)) {
        const entry = read(raw);
        if (!seats.includes(Number(key)) || entry === null) return null;
        out[Number(key)] = entry;
    }
    return out;
};

const readRules = (value: unknown): Rules | null => {
    if (!isRecord(value)) return null;
    const { impostors, mrWhite, openVote } = value;
    if (impostors !== null && !(isCount(impostors) && impostors > 0)) return null;
    if (typeof mrWhite !== 'boolean' || typeof openVote !== 'boolean') return null;
    return { impostors, mrWhite, openVote };
};

const readDeal = (value: unknown, seats: number[]): Deal | null => {
    if (!isRecord(value)) return null;
    const { id, civilian, impostor } = value;
    const roles = readBySeat(value.roles, seats, (role) => oneOf(ROLES, role));
    if (typeof id !== 'string' || !id || !isWord(civilian) || !isWord(impostor)) return null;
    if (!roles || !seats.every((seat) => roles[seat])) return null;
    return { id, civilian, impostor, roles };
};

const readStoredGuess = (value: unknown): Guess | null =>
    isRecord(value) && typeof value.text === 'string' && typeof value.hit === 'boolean'
        ? { text: value.text, hit: value.hit }
        : null;

/**
 * Rebuild a game from this device's storage, or null if any of it doesn't add up: starting again
 * is a nuisance, but a screen that crashes on every reload is worse.
 */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw) || !Array.isArray(raw.players) || raw.players.length === 0) return null;
    if (!raw.players.every(isLivePlayer)) return null;
    const players: LivePlayer[] = raw.players;
    const seats = seatsOf({ players });
    const count = (value: unknown) => (isCount(value) ? value : null);

    const phase = oneOf(PHASES, raw.phase);
    const rules = readRules(raw.rules);
    const deal = readDeal(raw.deal, seats);
    const order = readSeats(raw.order, seats);
    const out = readSeats(raw.out, seats);
    const candidates = readSeats(raw.candidates, seats);
    const votes = readBySeat(raw.votes, seats, (seat) => readSeats([seat], seats)?.[0] ?? null);
    const gained = readBySeat(raw.gained, seats, count);
    const scores = readBySeat(raw.scores, seats, count);
    const { hand, step, round, turn, runoff } = raw;
    if (!phase || !rules || !deal || !order || !out || !candidates) return null;
    if (!votes || !gained || !scores || typeof runoff !== 'boolean') return null;
    if (!isCount(hand) || !isCount(step) || !isCount(round) || !isCount(turn)) return null;

    const accused = raw.accused === null ? null : (readSeats([raw.accused], seats)?.[0] ?? null);
    const guess = readStoredGuess(raw.guess);
    const winner = oneOf(WINNERS, raw.winner);
    // What each phase can't do without.
    if (turn >= order.length) return null;
    if (raw.accused !== null && accused === null) return null;
    if (phase === 'vote' && candidates.length < 2) return null;
    if ((phase === 'guess' || phase === 'verdict') && accused === null) return null;
    if (phase === 'verdict' && !guess) return null;
    if (phase === 'end' && !winner) return null;

    return {
        phase,
        rules,
        players,
        deal,
        hand,
        step,
        round,
        order,
        turn,
        out,
        candidates,
        runoff,
        votes,
        accused,
        guess,
        winner,
        gained,
        scores,
    };
};
