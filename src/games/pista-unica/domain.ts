import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { isRightAnswer, likeness, likenessToWord, normalize } from './compare';
import { OFF, PICK, SETTING } from './manifest';

/**
 * Pista única, without a screen. A card goes choose (optional) → clues → compare → guess → result.
 * Everything random or read from a clock comes inside the actions, so the reducer stays pure.
 */
export type Phase = 'choose' | 'clues' | 'compare' | 'guess' | 'result' | 'final';

/** `blank`: every clue was cancelled, so there was nothing to guess from. Costs what a pass does. */
export type Outcome = 'hit' | 'miss' | 'pass' | 'blank';

export interface Rules {
    cards: number;
    /** 0 = no limit. */
    clueSeconds: number;
    pick: boolean;
}

export const rulesFrom = (settings: { choice: (id: string) => string }): Rules => {
    const timer = settings.choice(SETTING.clueTimer);
    return {
        cards: Number(settings.choice(SETTING.cards)),
        clueSeconds: timer === OFF ? 0 : Number(timer),
        pick: settings.choice(SETTING.wordChoice) === PICK,
    };
};

export const WORDS_TO_PICK = 3;
export const wordsPerCard = (rules: Rules): number => (rules.pick ? WORDS_TO_PICK : 1);

/** Nobody is thinking hard in these two, so they always move on by themselves. */
export const CHOOSE_SECONDS = 20;
export const COMPARE_SECONDS = 30;

export const MAX_CLUE_LENGTH = 24;
export const MAX_GUESS_LENGTH = 40;

/** The random part of a card, dealt by the host. */
export interface Card {
    /** Phones echo it, so an input from an older card is never believed. */
    nonce: string;
    words: string[];
}

export const makeCard = (words: string[]): Card => ({
    nonce: Math.random().toString(36).slice(2, 10),
    words,
});

/** Why the app cancels a clue. */
export type Flaw =
    | { kind: 'repeated' }
    /** Not the same word, but near enough: the table should know which one it met. */
    | { kind: 'similar'; to: string }
    | { kind: 'word' };

export interface Clue {
    id: number;
    seat: number;
    text: string;
    flaw: Flaw | null;
    /** Whether it reaches the guesser. The app decides first and the table has the last word. */
    kept: boolean;
}

/** A card already played. */
export interface Entry {
    word: string;
    guesser: number;
    guess: string;
    outcome: Outcome;
    /** The answer was not the word, but the table let it through. */
    forgiven: boolean;
    clues: Clue[];
}

export interface Game {
    phase: Phase;
    players: LivePlayer[];
    rules: Rules;
    /** Cards dealt in this session, changes of word included. Never goes back, not in a rematch. */
    turn: number;
    card: Card;
    /** Null while somebody is choosing it. */
    word: string | null;
    guesser: number;
    /** Who chooses the word. */
    picker: number;
    /** `serverNow()` time at which the phase closes by itself. */
    endsAt: number | null;
    clues: Clue[];
    history: Entry[];
    /** Cards in a row for which each seat has sent no clue. */
    missed: Record<number, number>;
}

export type Action =
    | { type: 'pick'; index: number; now: number }
    | { type: 'closeClues'; clues: Record<number, string[]>; now: number }
    | { type: 'closeCompare'; flips: Record<number, number[]> }
    | { type: 'guess'; text: string }
    | { type: 'pass' }
    | { type: 'forgive' }
    | { type: 'next'; card: Card; now: number }
    | { type: 'end' }
    /** The guesser is gone or won't guess: the card goes to the next one. */
    | { type: 'skip'; card: Card; now: number }
    /** Nobody knows the word: another one for the same guesser. */
    | { type: 'swap'; card: Card; now: number }
    | { type: 'restart'; card: Card; now: number };

/* ------------------------------------------------------------------ who does what */

/** With three at the table two clues would be too few, so each of the two writes a pair. */
export const cluesPerPlayer = (playerCount: number): number => (playerCount <= 3 ? 2 : 1);

type Table = Pick<Game, 'players' | 'guesser'>;

export const giversOf = ({ players, guesser }: Table): LivePlayer[] =>
    players.filter((player) => player.seat !== guesser);

const AWAY_AFTER = 2;
const isAway = (missed: Record<number, number>, seat: number): boolean =>
    (missed[seat] ?? 0) >= AWAY_AFTER;

/** The clue givers worth waiting for. Whoever has gone quiet still counts if they answer. */
export const expectedGivers = (game: Table & Pick<Game, 'missed'>): LivePlayer[] => {
    const givers = giversOf(game);
    const present = givers.filter(({ seat }) => !isAway(game.missed, seat));
    return present.length > 0 ? present : givers;
};

/** More than half of the clue givers who are there. */
export const majorityOf = (game: Table & Pick<Game, 'missed'>): number =>
    Math.floor(expectedGivers(game).length / 2) + 1;

/** Next seat round the table from `seat`, leaving out whoever has gone quiet if there is a choice. */
const seatAfter = (
    { players, missed }: Pick<Game, 'players' | 'missed'>,
    seat: number,
    except?: number,
): number => {
    const at = players.findIndex((player) => player.seat === seat);
    const round = players.map((_, step) => players[(at + 1 + step) % players.length].seat);
    const others = round.filter((other) => other !== except);
    return others.find((other) => !isAway(missed, other)) ?? others[0];
};

/* ------------------------------------------------------------------ the score */

export const hitsOf = (track: Outcome[]): number =>
    track.filter((outcome) => outcome === 'hit').length;

/** Cards gone from the pile: a miss takes the next one with it. */
export const cardsSpent = (track: Outcome[], cards: number): number =>
    Math.min(cards, track.length + track.filter((outcome) => outcome === 'miss').length);

export interface Rating {
    title: string;
    text: string;
}

const RATINGS: (Rating & { from: number })[] = [
    {
        from: 1,
        title: 'Una sola mente',
        text: 'Pleno. O sois telépatas o alguien ha hecho trampas.',
    },
    { from: 0.85, title: 'Telepatía', text: 'Os acabáis las frases. Los demás ya no os aguantan.' },
    { from: 0.7, title: 'Compenetrados', text: 'Si montáis una empresa, avisad.' },
    { from: 0.55, title: 'Buena onda', text: 'Hay conexión, con algún corte de cobertura.' },
    { from: 0.4, title: 'Os caéis bien', text: 'Entenderse ya es otra cosa.' },
    {
        from: 0.2,
        title: 'Diálogo de besugos',
        text: 'Los besugos han pedido que no los comparéis.',
    },
    {
        from: 0.01,
        title: 'Cada uno en su planeta',
        text: 'Algo habéis acertado. Hasta un reloj parado…',
    },
    {
        from: 0,
        title: 'Cero patatero',
        text: 'Acertar cero también tiene su mérito. Poco, pero lo tiene.',
    },
];

export const ratingFor = (hits: number, cards: number): Rating => {
    const share = cards > 0 ? hits / cards : 0;
    const { title, text } =
        RATINGS.find(({ from }) => share >= from) ?? RATINGS[RATINGS.length - 1];
    return { title, text };
};

/** The best of the cancelled clues: the ones that most people thought of at once. */
export interface Clash {
    word: string;
    text: string;
    seats: number[];
}

export const bestClashes = (history: Entry[], max: number): Clash[] =>
    history
        .flatMap(({ word, clues }) => {
            const clashes: Clash[] = [];
            for (const clue of clues) {
                if (clue.kept || !clue.flaw || clue.flaw.kind === 'word') continue;
                const met = clashes.find(({ text }) => likeness(text, clue.text) !== null);
                if (!met) clashes.push({ word, text: clue.text, seats: [clue.seat] });
                else if (!met.seats.includes(clue.seat)) met.seats.push(clue.seat);
            }
            return clashes;
        })
        .filter(({ seats }) => seats.length > 1)
        .sort((a, b) => b.seats.length - a.seats.length)
        .slice(0, max);

/* ------------------------------------------------------------------ the clues */

/** What stops a clue from being sent, or null. A look-alike can go: the table may let it live. */
export const clueProblem = (text: string, word: string): 'empty' | 'spaces' | 'word' | null => {
    const clue = text.trim();
    if (!normalize(clue)) return 'empty';
    if (/\s/.test(clue)) return 'spaces';
    return likenessToWord(clue, word) === 'same' ? 'word' : null;
};

/** The app's part of the comparison: every clue that meets another one, or the word, falls. */
export const compareClues = (clues: { seat: number; text: string }[], word: string): Clue[] =>
    clues.map(({ seat, text }, id) => {
        const others = clues.filter((_, other) => other !== id);
        const close = others.find((other) => likeness(text, other.text) === 'near');
        const flaw: Flaw | null = likenessToWord(text, word)
            ? { kind: 'word' }
            : others.some((other) => likeness(text, other.text) === 'same')
              ? { kind: 'repeated' }
              : close
                ? { kind: 'similar', to: close.text }
                : null;
        return { id, seat, text, flaw, kept: flaw === null };
    });

/** How many clue givers want the opposite of what the app decided for each clue. */
export const countFlips = (flips: Record<number, number[]>, id: number): number =>
    Object.values(flips).filter((ids) => ids.includes(id)).length;

/* ------------------------------------------------------------------ the rules */

const startClues = (game: Game, word: string, now: number): Game => ({
    ...game,
    phase: 'clues',
    word,
    endsAt: game.rules.clueSeconds > 0 ? now + game.rules.clueSeconds * 1_000 : null,
});

const deal = (game: Game, guesser: number, card: Card, now: number): Game => {
    const dealt: Game = {
        ...game,
        phase: 'choose',
        turn: game.turn + 1,
        card,
        word: null,
        guesser,
        picker: seatAfter(game, guesser, guesser),
        endsAt: now + CHOOSE_SECONDS * 1_000,
        clues: [],
    };
    // A tiny deck of their own may not have three to choose from.
    return card.words.length > 1 ? dealt : startClues(dealt, card.words[0], now);
};

export const createGame = (
    players: LivePlayer[],
    rules: Rules,
    card: Card,
    now: number,
    turn = 0,
): Game => {
    const [first] = players;
    const empty: Game = {
        phase: 'choose',
        players,
        rules,
        turn,
        card,
        word: null,
        guesser: first.seat,
        picker: first.seat,
        endsAt: null,
        clues: [],
        history: [],
        missed: {},
    };
    return deal(empty, first.seat, card, now);
};

const close = (game: Game, guess: string, outcome: Outcome): Game => ({
    ...game,
    phase: 'result',
    endsAt: null,
    history: [
        ...game.history,
        {
            word: game.word ?? '',
            guesser: game.guesser,
            guess,
            outcome,
            forgiven: false,
            clues: game.clues,
        },
    ],
});

export const trackOf = (history: Entry[]): Outcome[] => history.map(({ outcome }) => outcome);

export const isLastCard = ({ history, rules }: Pick<Game, 'history' | 'rules'>): boolean =>
    cardsSpent(trackOf(history), rules.cards) >= rules.cards;

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'pick': {
            const word = game.card.words[action.index];
            return game.phase === 'choose' && word ? startClues(game, word, action.now) : game;
        }
        case 'closeClues': {
            if (game.phase !== 'clues' || game.word === null) return game;
            const missed = { ...game.missed };
            const clues = giversOf(game).flatMap(({ seat }) => {
                const given = action.clues[seat] ?? [];
                missed[seat] = given.length > 0 ? 0 : (missed[seat] ?? 0) + 1;
                return given.map((text) => ({ seat, text }));
            });
            if (clues.length === 0) return game;
            return {
                ...game,
                phase: 'compare',
                missed,
                clues: compareClues(clues, game.word),
                endsAt: action.now + COMPARE_SECONDS * 1_000,
            };
        }
        case 'closeCompare': {
            if (game.phase !== 'compare') return game;
            const needed = majorityOf(game);
            const clues = game.clues.map((clue) =>
                countFlips(action.flips, clue.id) >= needed ? { ...clue, kept: !clue.kept } : clue,
            );
            const compared: Game = { ...game, clues, endsAt: null };
            return clues.some((clue) => clue.kept)
                ? { ...compared, phase: 'guess' }
                : close(compared, '', 'blank');
        }
        case 'guess':
            if (game.phase !== 'guess' || game.word === null) return game;
            return close(game, action.text, isRightAnswer(action.text, game.word) ? 'hit' : 'miss');
        case 'pass':
            return game.phase === 'guess' ? close(game, '', 'pass') : game;
        case 'forgive': {
            const last = game.history.at(-1);
            if (game.phase !== 'result' || last?.outcome !== 'miss') return game;
            return {
                ...game,
                history: [
                    ...game.history.slice(0, -1),
                    { ...last, outcome: 'hit', forgiven: true },
                ],
            };
        }
        case 'next':
            return game.phase === 'result' && !isLastCard(game)
                ? deal(game, seatAfter(game, game.guesser), action.card, action.now)
                : game;
        case 'end':
            return game.phase === 'result' && isLastCard(game) ? { ...game, phase: 'final' } : game;
        case 'skip':
            return game.phase === 'choose' || game.phase === 'clues'
                ? deal(game, seatAfter(game, game.guesser), action.card, action.now)
                : game;
        case 'swap':
            return game.phase === 'clues'
                ? deal(game, game.guesser, action.card, action.now)
                : game;
        case 'restart': {
            if (game.phase !== 'final') return game;
            const again = createGame(game.players, game.rules, action.card, action.now, game.turn);
            // Whoever did not get to guess last time goes first.
            return { ...again, ...seatsFrom(again, seatAfter(again, game.guesser)) };
        }
    }
};

const seatsFrom = (game: Game, guesser: number): Pick<Game, 'guesser' | 'picker'> => ({
    guesser,
    picker: seatAfter(game, guesser, guesser),
});

/* ------------------------------------------------------------------ wire format */

const STEPS = 1_000;

/**
 * One channel per card. Each phone has one thing to say at a time and its latest word is the one
 * that counts, so the phases of a card can share it; the nonce covers the lap after a thousand.
 */
export const stepOf = (turn: number): number => turn % STEPS;

export type PhoneInput = { nonce: string } & (
    | { kind: 'pick'; index: number }
    | { kind: 'clues'; clues: string[] }
    /** `flips`: the clues this player would have the other way round. `ok`: done comparing. */
    | { kind: 'compare'; flips: number[]; ok: boolean }
    | { kind: 'guess'; text: string }
    | { kind: 'pass' }
    | { kind: 'forgive'; yes: boolean }
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Phones are untrusted: shape, size and that it belongs to THIS card, or it was never sent. */
export const readInput = (value: unknown, nonce: string): PhoneInput | null => {
    if (!isRecord(value) || value.nonce !== nonce) return null;
    switch (value.kind) {
        case 'pick':
            return isCount(value.index) ? { nonce, kind: 'pick', index: value.index } : null;
        case 'clues': {
            if (!Array.isArray(value.clues)) return null;
            const clues = value.clues
                .filter((clue): clue is string => typeof clue === 'string')
                .map((clue) => clue.trim().slice(0, MAX_CLUE_LENGTH))
                .filter((clue) => normalize(clue) !== '' && !/\s/.test(clue));
            return clues.length > 0 ? { nonce, kind: 'clues', clues } : null;
        }
        case 'compare':
            return Array.isArray(value.flips)
                ? {
                      nonce,
                      kind: 'compare',
                      flips: [...new Set(value.flips.filter(isCount))],
                      ok: value.ok === true,
                  }
                : null;
        case 'guess': {
            const text =
                typeof value.text === 'string' ? value.text.trim().slice(0, MAX_GUESS_LENGTH) : '';
            return normalize(text) ? { nonce, kind: 'guess', text } : null;
        }
        case 'pass':
            return { nonce, kind: 'pass' };
        case 'forgive':
            return { nonce, kind: 'forgive', yes: value.yes === true };
        default:
            return null;
    }
};

/**
 * What everybody may see, the guesser included: also what the television shows. The word and the
 * cancelled clues are in it only once the card is over.
 */
export interface PistaState {
    phase: Phase;
    players: LivePlayer[];
    nonce: string;
    /** Where phones send their input and clue givers find the word. */
    channel: number;
    cards: number;
    /** 1-based, counting the cards that a miss took away. */
    cardNumber: number;
    guesser: number;
    picker: number;
    cluesPerPlayer: number;
    clueSeconds: number;
    endsAt: number | null;
    /** `clues`: seats whose clue is in. `compare`: seats that agree. `result`: seats that forgive. */
    ready: number[];
    /** Votes needed to overrule the app or to forgive an answer. */
    majority: number;
    /** `guess`: the clues that survived. */
    clues: { seat: number; text: string }[];
    cancelledCount: number;
    track: Outcome[];
    /** The last card played: the one on show in `result`, something to look at in the waits. */
    last: Entry | null;
    /** Only at the end. */
    history: Entry[];
}

/** What a clue giver's phone gets over its private channel, and the guesser's never does. */
export interface GiverSecret {
    nonce: string;
    /** `choose`: what there is to choose from. */
    words: string[];
    word: string | null;
    /** This player's own clues, for a phone that reloads. */
    mine: string[];
    clues: (Clue & { votes: number })[];
    flips: number[];
}

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['choose', 'clues', 'compare', 'guess', 'result', 'final'];
const OUTCOMES: readonly Outcome[] = ['hit', 'miss', 'pass', 'blank'];

/** Every element read, or null when any of them is off. */
const readList = <T>(value: unknown, read: (item: unknown) => T | null): T[] | null => {
    if (!Array.isArray(value)) return null;
    const items: T[] = [];
    for (const raw of value) {
        const item = read(raw);
        if (item === null) return null;
        items.push(item);
    }
    return items;
};

const readText = (value: unknown): string | null =>
    typeof value === 'string' && value !== '' ? value : null;

const readFlaw = (value: unknown): Flaw | null => {
    if (!isRecord(value)) return null;
    if (value.kind === 'repeated' || value.kind === 'word') return { kind: value.kind };
    const to = readText(value.to);
    return value.kind === 'similar' && to ? { kind: 'similar', to } : null;
};

const readClue = (value: unknown): Clue | null => {
    if (!isRecord(value) || !isCount(value.id) || !isCount(value.seat)) return null;
    const text = readText(value.text);
    const flaw = readFlaw(value.flaw);
    if (!text || typeof value.kept !== 'boolean' || (value.flaw !== null && !flaw)) return null;
    return { id: value.id, seat: value.seat, text, flaw, kept: value.kept };
};

const readEntry = (value: unknown): Entry | null => {
    if (!isRecord(value) || !isCount(value.guesser) || typeof value.guess !== 'string') return null;
    const word = readText(value.word);
    const clues = readList(value.clues, readClue);
    const outcome = OUTCOMES.find((known) => known === value.outcome);
    if (!word || !clues || !outcome) return null;
    return {
        word,
        guesser: value.guesser,
        guess: value.guess,
        outcome,
        forgiven: value.forgiven === true,
        clues,
    };
};

const readRules = (value: unknown): Rules | null =>
    isRecord(value) &&
    isCount(value.cards) &&
    value.cards > 0 &&
    isCount(value.clueSeconds) &&
    typeof value.pick === 'boolean'
        ? { cards: value.cards, clueSeconds: value.clueSeconds, pick: value.pick }
        : null;

const readCard = (value: unknown): Card | null => {
    if (!isRecord(value)) return null;
    const nonce = readText(value.nonce);
    const words = readList(value.words, readText);
    return nonce && words && words.length > 0 ? { nonce, words } : null;
};

const readMissed = (value: unknown): Record<number, number> | null => {
    if (!isRecord(value)) return null;
    const missed: Record<number, number> = {};
    for (const [seat, count] of Object.entries(value)) {
        if (!isCount(Number(seat)) || !isCount(count)) return null;
        missed[Number(seat)] = count;
    }
    return missed;
};

/** Rebuild a game from this device's storage, or null if any of it doesn't add up. */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw)) return null;
    const { turn, guesser, picker, endsAt, players } = raw;
    const phase = PHASES.find((known) => known === raw.phase);
    const rules = readRules(raw.rules);
    const card = readCard(raw.card);
    const word = readText(raw.word);
    const clues = readList(raw.clues, readClue);
    const history = readList(raw.history, readEntry);
    const missed = readMissed(raw.missed);
    if (!phase || !rules || !card || !clues || !history || !missed) return null;
    if (!Array.isArray(players) || players.length < 3 || !players.every(isLivePlayer)) return null;
    if (!isCount(turn) || !isCount(guesser) || !isCount(picker)) return null;
    if (endsAt !== null && typeof endsAt !== 'number') return null;
    if (![guesser, picker].every((seat) => players.some((player) => player.seat === seat))) {
        return null;
    }
    if ((word === null) !== (phase === 'choose')) return null;
    if ((phase === 'compare' || phase === 'guess') && clues.length === 0) return null;
    if ((phase === 'result' || phase === 'final') && history.length === 0) return null;
    return {
        phase,
        players,
        rules,
        turn,
        card,
        word,
        guesser,
        picker,
        endsAt,
        clues,
        history,
        missed,
    };
};
