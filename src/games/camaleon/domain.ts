/**
 * El Camaleón domain.
 *
 * A round: a board of 16 words on one theme; everyone but the chameleon knows which one is secret.
 * Each player says ONE word about it, the table votes, and a chameleon who is caught gets a last
 * shot at naming the secret word. Rounds go on until somebody reaches the target score.
 *
 * Everything here is pure: chance arrives inside the actions as a `Deal`, and time as `now`.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { tally } from '../_shared/live/tally';
import { CLUE_MODE, OFF, SETTING, THEME_PICK } from './manifest';
import { BOARD_SIZE, fold, isTopic, type Topic } from './topic';

export type Phase = 'pick' | 'clues' | 'vote' | 'guess' | 'result' | 'final';

export const MAX_CLUE_LENGTH = 20;

/** Points for each way a round can end. */
export const POINTS = {
    escaped: 2,
    /** The chameleon got away, but not from whoever voted for them. */
    sawThrough: 1,
    guessed: 1,
    caught: 2,
} as const;

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    clueMode: 'aloud' | 'typed';
    /** Whether a player chooses between two themes, or one just comes up. */
    playerPicks: boolean;
    /** Time to debate and vote, or 0 for no limit. */
    voteSeconds: number;
    target: number;
}

export const rulesFrom = (settings: { choice: (id: string) => string }): Rules => {
    const timer = settings.choice(SETTING.voteTimer);
    return {
        clueMode: settings.choice(SETTING.clueMode) === CLUE_MODE.typed ? 'typed' : 'aloud',
        playerPicks: settings.choice(SETTING.themePick) === THEME_PICK.player,
        voteSeconds: timer === OFF ? 0 : Number(timer),
        target: Number(settings.choice(SETTING.target)),
    };
};

/** The random part of a round, rolled by the host and handed to the reducer. */
export interface Deal {
    /** Identifies the round: phones echo it, so an answer to an older one is never believed. */
    nonce: string;
    /** One theme, or two to choose from, with their words already in board order. */
    topics: Topic[];
    /** Where the secret word is, whichever theme is chosen. */
    cell: number;
    /** Seat of the chameleon. */
    chameleon: number;
    /** Seats in speaking order. The last one chooses the theme. */
    order: number[];
}

/** What one phone gets over its private channel. */
export interface Secret {
    nonce: string;
    /** The secret word's place on the board, or null for the chameleon. */
    cell: number | null;
}

export type Outcome = 'escaped' | 'guessed' | 'failed';

export interface RoundResult {
    outcome: Outcome;
    /** The cell the chameleon named, or null when they had no need to, or didn't answer. */
    guess: number | null;
    gained: Record<number, number>;
}

export interface Game {
    phase: Phase;
    rules: Rules;
    players: LivePlayer[];
    /** Deals so far. Never goes back, not even on a rematch: it names the input channels. */
    turn: number;
    /** 1-based within the current game. */
    hand: number;
    deal: Deal;
    /** Index in `deal.topics`, or null while it is being chosen. */
    choice: number | null;
    /** `aloud`: how many have spoken. */
    spoken: number;
    /** `typed`: every word, once they are shown. */
    words: Record<number, string>;
    /** In `serverNow()` time. */
    voteEndsAt: number | null;
    votes: Record<number, number>;
    result: RoundResult | null;
    scores: Record<number, number>;
}

export type Action =
    | { type: 'pick'; choice: number }
    | { type: 'spoke'; seat: number; now: number }
    | { type: 'words'; words: Record<number, string>; now: number }
    | { type: 'closeVote'; votes: Record<number, number> }
    | { type: 'guess'; cell: number | null }
    | { type: 'redeal'; deal: Deal }
    | { type: 'next'; deal: Deal }
    | { type: 'finish' }
    | { type: 'restart'; deal: Deal };

type Dealt = Pick<
    Game,
    'phase' | 'deal' | 'choice' | 'spoken' | 'words' | 'voteEndsAt' | 'votes' | 'result'
>;

const dealt = (deal: Deal): Dealt => ({
    phase: deal.topics.length > 1 ? 'pick' : 'clues',
    deal,
    choice: deal.topics.length > 1 ? null : 0,
    spoken: 0,
    words: {},
    voteEndsAt: null,
    votes: {},
    result: null,
});

export const createGame = (players: LivePlayer[], rules: Rules, deal: Deal): Game => ({
    ...dealt(deal),
    rules,
    players,
    turn: 0,
    hand: 1,
    scores: {},
});

export const topicOf = (game: Pick<Game, 'deal' | 'choice'>): Topic | null =>
    game.choice === null ? null : (game.deal.topics[game.choice] ?? null);

/** Who chooses the theme: the last to speak, so that they are not left with the worst of it. */
export const pickerOf = (game: Pick<Game, 'deal'>): number => game.deal.order.at(-1) ?? 0;

/** Who has the floor, or null once everybody has spoken. */
export const speakingSeat = ({
    order,
    spoken,
}: {
    order: number[];
    spoken: number;
}): number | null => order[spoken] ?? null;

const speakerOf = ({ deal, spoken }: Game): number | null =>
    speakingSeat({ order: deal.order, spoken });

/** Who the table points at. A tie points at nobody. */
export const accusedOf = (votes: Record<number, number>): number | null => {
    const { leaders } = tally(votes);
    return leaders.length === 1 ? leaders[0] : null;
};

export const isOver = (game: Pick<Game, 'scores' | 'rules'>): boolean =>
    Object.values(game.scores).some((score) => score >= game.rules.target);

/** A new theme can still come up while nobody has said a word about this one. */
export const canRedeal = (game: Pick<Game, 'phase' | 'spoken'>): boolean =>
    game.phase === 'clues' && game.spoken === 0;

const gainedBy = (game: Game, outcome: Outcome): Record<number, number> => {
    const { chameleon } = game.deal;
    if (outcome === 'guessed') return { [chameleon]: POINTS.guessed };
    const gained: Record<number, number> = {};
    if (outcome === 'escaped') gained[chameleon] = POINTS.escaped;
    for (const { seat } of game.players) {
        if (seat === chameleon) continue;
        if (outcome === 'failed') gained[seat] = POINTS.caught;
        else if (game.votes[seat] === chameleon) gained[seat] = POINTS.sawThrough;
    }
    return gained;
};

const settle = (game: Game, outcome: Outcome, guess: number | null): Game => {
    const gained = gainedBy(game, outcome);
    const scores = { ...game.scores };
    for (const { seat } of game.players) scores[seat] = (scores[seat] ?? 0) + (gained[seat] ?? 0);
    return { ...game, phase: 'result', result: { outcome, guess, gained }, scores };
};

const openVote = (game: Game, now: number): Game => ({
    ...game,
    phase: 'vote',
    voteEndsAt: game.rules.voteSeconds > 0 ? now + game.rules.voteSeconds * 1_000 : null,
});

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'pick':
            return game.phase === 'pick' && game.deal.topics[action.choice]
                ? { ...game, phase: 'clues', choice: action.choice }
                : game;
        case 'spoke': {
            if (game.phase !== 'clues' || speakerOf(game) !== action.seat) return game;
            const next = { ...game, spoken: game.spoken + 1 };
            return speakerOf(next) === null ? openVote(next, action.now) : next;
        }
        case 'words':
            return game.phase === 'clues' && game.rules.clueMode === 'typed'
                ? openVote({ ...game, words: action.words }, action.now)
                : game;
        case 'closeVote': {
            if (game.phase !== 'vote') return game;
            const closed: Game = { ...game, votes: action.votes, voteEndsAt: null };
            return accusedOf(action.votes) === game.deal.chameleon
                ? { ...closed, phase: 'guess' }
                : settle(closed, 'escaped', null);
        }
        case 'guess':
            return game.phase === 'guess'
                ? settle(game, action.cell === game.deal.cell ? 'guessed' : 'failed', action.cell)
                : game;
        case 'redeal':
            return canRedeal(game) ? { ...game, ...dealt(action.deal), turn: game.turn + 1 } : game;
        case 'next':
            return game.phase === 'result' && !isOver(game)
                ? { ...game, ...dealt(action.deal), turn: game.turn + 1, hand: game.hand + 1 }
                : game;
        case 'finish':
            return game.phase === 'result' && isOver(game) ? { ...game, phase: 'final' } : game;
        case 'restart':
            return game.phase === 'final'
                ? {
                      ...createGame(game.players, game.rules, action.deal),
                      turn: game.turn + 1,
                  }
                : game;
    }
};

export interface Standing extends LivePlayer {
    score: number;
    /** 1-based; equal scores share the place. */
    rank: number;
}

export const standings = (game: Pick<Game, 'players' | 'scores'>): Standing[] => {
    const scoreOf = ({ seat }: LivePlayer) => game.scores[seat] ?? 0;
    return game.players
        .map((player) => ({
            ...player,
            score: scoreOf(player),
            rank: game.players.filter((other) => scoreOf(other) > scoreOf(player)).length + 1,
        }))
        .sort((a, b) => b.score - a.score || a.seat - b.seat);
};

/* ------------------------------------------------------------------ wire format */

const STEPS = { pick: 0, clues: 1, vote: 2, guess: 3 } as const;

/** What `session.bucket` turns into an input channel. Phases that ask for nothing keep the last. */
export const stepOf = (turn: number, phase: Phase): number =>
    turn * 4 + (phase === 'result' || phase === 'final' ? STEPS.guess : STEPS[phase]);

export type PhoneInput = { nonce: string } & (
    | { choice: number }
    | { said: true }
    | { word: string }
    | { vote: number | null }
    | { cell: number; sure: boolean }
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;
const isText = (value: unknown): value is string => typeof value === 'string';
const isCell = (value: unknown): value is number => isCount(value) && value < BOARD_SIZE;

/** Phones are untrusted: every reader checks the shape and that it belongs to THIS round. */
const fromRound = (value: unknown, nonce: string): Record<string, unknown> | null =>
    isRecord(value) && value.nonce === nonce ? value : null;

export const readChoice = (value: unknown, nonce: string, options: number): number | null => {
    const choice = fromRound(value, nonce)?.choice;
    return isCount(choice) && choice < options ? choice : null;
};

export const readSaid = (value: unknown, nonce: string): boolean =>
    fromRound(value, nonce)?.said === true;

/** A typed word as it will be shown, or null when it is blank, too long or on the board. */
export const cleanWord = (raw: string, board: readonly string[]): string | null => {
    const word = raw.trim().replace(/\s+/g, ' ');
    if (word === '' || word.length > MAX_CLUE_LENGTH) return null;
    return board.some((other) => fold(other) === fold(word)) ? null : word;
};

export const readWord = (
    value: unknown,
    nonce: string,
    board: readonly string[],
): string | null => {
    const word = fromRound(value, nonce)?.word;
    return typeof word === 'string' ? cleanWord(word, board) : null;
};

/** Null also when the vote has been taken back. */
export const readVote = (
    value: unknown,
    nonce: string,
    voter: number,
    players: readonly LivePlayer[],
): number | null => {
    const vote = fromRound(value, nonce)?.vote;
    return typeof vote === 'number' &&
        vote !== voter &&
        players.some((player) => player.seat === vote)
        ? vote
        : null;
};

export const readGuess = (
    value: unknown,
    nonce: string,
): { cell: number; sure: boolean } | null => {
    const input = fromRound(value, nonce);
    return input && isCell(input.cell) ? { cell: input.cell, sure: input.sure === true } : null;
};

/** What everybody may see. Who the chameleon is joins it once they are caught or have escaped. */
export interface CamaleonState {
    phase: Phase;
    players: LivePlayer[];
    hand: number;
    target: number;
    nonce: string;
    /** Where phones send what this phase asks of them. */
    inputRound: number;
    /** Where each phone finds this round's secret. */
    secretRound: number;
    picker: number;
    /** `pick`: the themes on offer, with a taste of each. */
    offers: { theme: string; sample: string }[];
    topic: Topic | null;
    clueMode: Rules['clueMode'];
    order: number[];
    spoken: number;
    /** Seats that have already answered what this phase asks. Never what they answered. */
    ready: number[];
    words: Record<number, string>;
    voteEndsAt: number | null;
    voteSeconds: number;
    votes: Record<number, number>;
    chameleon: number | null;
    /** `guess`: the cell the chameleon has a finger on. */
    pointing: number | null;
    cell: number | null;
    result: RoundResult | null;
    scores: Record<number, number>;
}

/** Everyone's card, by seat, while a card is of any use. */
export const secretsOf = (game: Game): Record<number, Secret> | null => {
    if (game.phase !== 'clues' && game.phase !== 'vote') return null;
    const { nonce, chameleon, cell } = game.deal;
    return Object.fromEntries(
        game.players.map(({ seat }) => [seat, { nonce, cell: seat === chameleon ? null : cell }]),
    );
};

/** The game as the room sees it, with what the phones have answered so far. */
export const publicState = (
    game: Game,
    live: { bucket: (n: number) => number; ready: number[]; pointing: number | null },
): CamaleonState => {
    const { phase, turn, deal, rules } = game;
    const unmasked = phase === 'guess' || phase === 'result';
    return {
        phase,
        players: game.players,
        hand: game.hand,
        target: rules.target,
        nonce: deal.nonce,
        inputRound: live.bucket(stepOf(turn, phase)),
        secretRound: live.bucket(stepOf(turn, 'clues')),
        picker: pickerOf(game),
        offers:
            phase === 'pick'
                ? deal.topics.map(({ theme, words }) => ({
                      theme,
                      sample: words.slice(0, 4).join(', '),
                  }))
                : [],
        topic: phase === 'final' ? null : topicOf(game),
        clueMode: rules.clueMode,
        order: deal.order,
        spoken: game.spoken,
        ready: live.ready,
        words: game.words,
        voteEndsAt: game.voteEndsAt,
        voteSeconds: rules.voteSeconds,
        votes: unmasked ? game.votes : {},
        chameleon: unmasked ? deal.chameleon : null,
        pointing: phase === 'guess' ? live.pointing : null,
        cell: phase === 'result' ? deal.cell : null,
        result: phase === 'result' ? game.result : null,
        scores: game.scores,
    };
};

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['pick', 'clues', 'vote', 'guess', 'result', 'final'];
const OUTCOMES: readonly Outcome[] = ['escaped', 'guessed', 'failed'];

/** `{ [seat]: V }`, or null when any entry is off. */
const readBySeat = <V>(
    value: unknown,
    seats: readonly number[],
    accepts: (entry: unknown) => entry is V,
): Record<number, V> | null => {
    if (!isRecord(value)) return null;
    const out: Record<number, V> = {};
    for (const [key, entry] of Object.entries(value)) {
        const seat = Number(key);
        if (!seats.includes(seat) || !accepts(entry)) return null;
        out[seat] = entry;
    }
    return out;
};

const readRules = (value: unknown): Rules | null => {
    if (!isRecord(value)) return null;
    const { clueMode, playerPicks, voteSeconds, target } = value;
    if (clueMode !== 'aloud' && clueMode !== 'typed') return null;
    if (typeof playerPicks !== 'boolean' || !isCount(voteSeconds)) return null;
    return isCount(target) && target > 0 ? { clueMode, playerPicks, voteSeconds, target } : null;
};

const readDeal = (value: unknown, seats: readonly number[]): Deal | null => {
    if (!isRecord(value)) return null;
    const { nonce, topics, cell, chameleon, order } = value;
    if (typeof nonce !== 'string' || nonce === '' || !isCell(cell)) return null;
    if (!Array.isArray(topics) || topics.length === 0 || !topics.every(isTopic)) return null;
    if (!isCount(chameleon) || !seats.includes(chameleon)) return null;
    if (!Array.isArray(order) || !order.every(isCount)) return null;
    if (order.length !== seats.length || !seats.every((seat) => order.includes(seat))) return null;
    return { nonce, topics, cell, chameleon, order };
};

const readResult = (value: unknown, seats: readonly number[]): RoundResult | null => {
    if (!isRecord(value)) return null;
    const outcome = OUTCOMES.find((known) => known === value.outcome);
    const gained = readBySeat(value.gained, seats, isCount);
    const { guess } = value;
    if (!outcome || !gained || (guess !== null && !isCell(guess))) return null;
    return { outcome, guess, gained };
};

/** Rebuild a game from this device's storage, or null if any of it doesn't add up. */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw)) return null;
    const { players, turn, hand, choice, spoken, voteEndsAt } = raw;
    const phase = PHASES.find((known) => known === raw.phase);
    if (!phase || !Array.isArray(players) || players.length < 2) return null;
    if (!players.every(isLivePlayer)) return null;
    const seats = players.map((player) => player.seat);
    const isSeat = (value: unknown): value is number => isCount(value) && seats.includes(value);

    const rules = readRules(raw.rules);
    const deal = readDeal(raw.deal, seats);
    const words = readBySeat(raw.words, seats, isText);
    const votes = readBySeat(raw.votes, seats, isSeat);
    const scores = readBySeat(raw.scores, seats, isCount);
    const result = readResult(raw.result, seats);
    if (!rules || !deal || !words || !votes || !scores) return null;
    if (!isCount(turn) || !isCount(hand) || !isCount(spoken)) return null;
    if (voteEndsAt !== null && typeof voteEndsAt !== 'number') return null;
    if (choice !== null && (!isCount(choice) || choice >= deal.topics.length)) return null;

    // What each phase can't do without.
    if ((phase === 'pick') !== (choice === null)) return null;
    if (phase === 'clues' && spoken >= seats.length) return null;
    if (phase === 'result' && !result) return null;

    return {
        phase,
        rules,
        players,
        turn,
        hand,
        deal,
        choice,
        spoken,
        words,
        voteEndsAt,
        votes,
        result,
        scores,
    };
};

/* ------------------------------------------------------------------ dice */

type Random = () => number;

const shuffle = <T>(items: readonly T[], random: Random): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

/**
 * A round's dice, over the themes the deck has just given. Two of them are loaded, once each:
 * speaking first is the chameleon's worst seat, and being the chameleon twice running gets old. A
 * second roll makes both rare without making either impossible, which would clear a player.
 */
export const rollDeal = (
    topics: readonly Topic[],
    players: readonly LivePlayer[],
    lastChameleon: number | null,
    random: Random = Math.random,
): Deal => {
    const seats = players.map((player) => player.seat);
    const anyone = () => seats[Math.floor(random() * seats.length)];
    const first = anyone();
    const chameleon = first === lastChameleon ? anyone() : first;
    const order = shuffle(seats, random);
    return {
        nonce: Math.floor(random() * 36 ** 8).toString(36),
        topics: topics.map(({ theme, words }) => ({ theme, words: shuffle(words, random) })),
        cell: Math.floor(random() * BOARD_SIZE),
        chameleon,
        order: order[0] === chameleon ? shuffle(seats, random) : order,
    };
};
