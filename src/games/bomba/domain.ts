/**
 * La Bomba domain: a hot potato with a hidden fuse, on the live channel.
 *
 * A round: a prompt comes up (a category, or a syllable a word must have) and somebody holds the
 * bomb. They say something that fits OUT LOUD and pass it on from their phone. The rest may send it
 * back if the answer was no good. Whoever holds it when it blows is hit, and opens the next round.
 *
 * It is played to `lives` (the last one standing wins) or to a number of `rounds` (fewest hits
 * wins). Everything here is pure: dice arrive inside the actions as a `Deal`, and the time as `now`.
 *
 * The one secret is `explodesAt`. It stays on the host's device: `toPublic` decides what leaves it.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { SETTING } from './manifest';
import { Syllable, syllableId, SYLLABLES } from './syllables';

export type Phase = 'ready' | 'playing' | 'boom' | 'final';
export type Mode = 'classic' | 'syllable' | 'mix';
export type Fuse = 'short' | 'normal' | 'long';
export type Prompt = { kind: 'category'; text: string } | ({ kind: 'syllable' } & Syllable);

/** Time to look at the phone and read who starts, before the first bomb of a game. */
export const READY_MS = 6_000;
/** The holder cannot get rid of the bomb before this: long enough to have to say something. */
export const LOCK_MS = 1_000;
/** How long the table has to send a bad answer back. */
export const VETO_MS = 3_000;
/** The last votes leave the phones in time and still have to get here. */
export const VETO_GRACE_MS = 800;
/** Longer than the veto, which may still change who was hit. */
export const BOOM_MS = 7_000;
/** With the bomb still for this long, the host is offered a way round whoever has left. */
export const STALLED_MS = 8_000;

/** Shortest and longest fuse, in ms. Wide on purpose: nobody can learn to count it. */
export const FUSES: Record<Fuse, readonly [number, number]> = {
    short: [9_000, 24_000],
    normal: [14_000, 42_000],
    long: [25_000, 65_000],
};

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    mode: Mode;
    /** Hits each player can take, or null when it is played to a number of rounds. */
    lives: number | null;
    rounds: number | null;
    fuse: Fuse;
    veto: boolean;
}

export const DEFAULT_RULES: Rules = {
    mode: 'classic',
    lives: 2,
    rounds: null,
    fuse: 'normal',
    veto: true,
};

const isMode = (value: unknown): value is Mode =>
    value === 'classic' || value === 'syllable' || value === 'mix';
const isFuse = (value: unknown): value is Fuse =>
    value === 'short' || value === 'normal' || value === 'long';

export const rulesFrom = (settings: {
    choice: (id: string) => string;
    flag: (id: string) => boolean;
}): Rules => {
    const mode = settings.choice(SETTING.mode);
    const fuse = settings.choice(SETTING.fuse);
    const toRounds = settings.choice(SETTING.goal) === 'rounds';
    return {
        mode: isMode(mode) ? mode : DEFAULT_RULES.mode,
        lives: toRounds ? null : Number(settings.choice(SETTING.lives)),
        rounds: toRounds ? Number(settings.choice(SETTING.rounds)) : null,
        fuse: isFuse(fuse) ? fuse : DEFAULT_RULES.fuse,
        veto: settings.flag(SETTING.veto),
    };
};

/** The random part of a round, rolled by the host and handed to the reducer. */
export interface Deal {
    /** Identifies the round: phones echo it, so an input from an older one is never believed. */
    nonce: string;
    prompt: Prompt;
    fuseMs: number;
    /** Seat that starts when nobody has just been hit. */
    starter: number;
}

/** What the rules need to know about the table. The game and its public state both have it. */
export interface Table {
    players: LivePlayer[];
    rules: Pick<Rules, 'lives' | 'rounds' | 'veto'>;
    /** Who was hit in each round, in order. Lives, hits and standings all come from here. */
    victims: number[];
    /** Players the host skipped, with the `pass` it happened at. They are out until they say so. */
    away: Record<number, number>;
}

export interface Game extends Table {
    phase: Phase;
    rules: Rules;
    /** Never resets within a session, not even on a rematch: it names the input buckets. */
    turn: number;
    /** 1-based within the current game. */
    round: number;
    nonce: string;
    prompt: Prompt;
    fuseMs: number;
    /** SECRET. When the bomb blows, in `serverNow()` time; null while it is not lit. */
    explodesAt: number | null;
    /** Seat with the bomb; at `boom`, whoever was hit. */
    holder: number;
    /** When the bomb reached them. The wait to pass it and the veto both count from here. */
    heldSince: number;
    /** Hand-overs so far. Never resets either, so one tap can never count twice. */
    pass: number;
    /** Who has just passed it and may still get it back, or null. */
    passedBy: number | null;
    /** The table has just sent the bomb back to `holder`. */
    refused: boolean;
    /** When `ready` or `boom` moves on by itself. */
    nextAt: number | null;
    /** Syllables already dealt: the deck of the options only remembers categories. */
    usedSyllables: string[];
}

export type Action =
    | { type: 'begin'; now: number }
    | { type: 'pass'; pass: number; now: number }
    | { type: 'veto'; pass: number; now: number }
    | { type: 'explode'; now: number }
    | { type: 'next'; deal: Deal; now: number }
    | { type: 'skip'; pass: number; now: number }
    | { type: 'back'; seat: number }
    | { type: 'restart'; deal: Deal; now: number };

/* ------------------------------------------------------------------ the table */

export const nameOf = (table: Pick<Table, 'players'>, seat: number): string =>
    table.players.find((player) => player.seat === seat)?.name ?? 'Alguien';

export const hitsOf = (table: Pick<Table, 'victims'>, seat: number): number =>
    table.victims.filter((victim) => victim === seat).length;

/** Lives left, or null when nobody has any to lose. */
export const livesOf = (table: Table, seat: number): number | null =>
    table.rules.lives === null ? null : Math.max(0, table.rules.lives - hitsOf(table, seat));

export const isOut = (table: Table, seat: number): boolean => livesOf(table, seat) === 0;
export const isAway = (table: Pick<Table, 'away'>, seat: number): boolean =>
    table.away[seat] !== undefined;

/** Who the bomb can still reach. */
export const inPlay = (table: Table): LivePlayer[] =>
    table.players.filter(({ seat }) => !isOut(table, seat) && !isAway(table, seat));

/** Who gets the bomb after `seat`: the next one round the table that is still playing. */
export const nextSeat = (table: Table, seat: number): number => {
    const start = table.players.findIndex((player) => player.seat === seat);
    const order = [...table.players.slice(start + 1), ...table.players.slice(0, start + 1)];
    const playing = new Set(inPlay(table).map((player) => player.seat));
    return order.find((player) => playing.has(player.seat))?.seat ?? seat;
};

/** Who opens the next round: whoever was hit, if they are still in it. */
export const openerOf = (table: Table, victim: number): number =>
    inPlay(table).some(({ seat }) => seat === victim) ? victim : nextSeat(table, victim);

/** Hand-overs until the bomb reaches `me`, or null if it never will. */
export const passesUntil = (table: Table, holder: number, me: number): number | null => {
    let seat = holder;
    for (let count = 1; count <= table.players.length; count += 1) {
        seat = nextSeat(table, seat);
        if (seat === me) return count;
    }
    return null;
};

/** The game ends after this round. */
export const isOver = (table: Table): boolean =>
    inPlay(table).length < 2 ||
    (table.rules.rounds !== null && table.victims.length >= table.rules.rounds);

/** Whoever has run out of lives judges too: it is the best seat in the house. */
export const vetoersOf = (table: Table, passedBy: number | null): LivePlayer[] =>
    table.rules.veto && passedBy !== null
        ? table.players.filter(({ seat }) => seat !== passedBy && !isAway(table, seat))
        : [];

/**
 * Votes that send the bomb back: more than half of the rest. Null when there is no vote to hold,
 * and that includes a rest of one: the holder alone could return the bomb for ever.
 */
export const vetoesNeeded = (table: Table, passedBy: number | null): number | null => {
    const voters = vetoersOf(table, passedBy).length;
    return voters < 2 ? null : Math.floor(voters / 2) + 1;
};

/* ------------------------------------------------------------------ the rules */

const remember = (used: string[], prompt: Prompt): string[] =>
    prompt.kind === 'category' ? used : [...new Set([...used, syllableId(prompt)])];

export const createGame = (players: LivePlayer[], rules: Rules, deal: Deal, now: number): Game => ({
    phase: 'ready',
    rules,
    players,
    turn: 0,
    round: 1,
    nonce: deal.nonce,
    prompt: deal.prompt,
    fuseMs: deal.fuseMs,
    explodesAt: null,
    holder: deal.starter,
    heldSince: now,
    pass: 0,
    passedBy: null,
    refused: false,
    nextAt: now + READY_MS,
    victims: [],
    away: {},
    usedSyllables: remember([], deal.prompt),
});

const light = (game: Game, now: number): Game => ({
    ...game,
    phase: 'playing',
    explodesAt: now + game.fuseMs,
    heldSince: now,
    passedBy: null,
    refused: false,
    nextAt: null,
});

const handOver = (game: Game, holder: number, passedBy: number | null, now: number): Game => ({
    ...game,
    holder,
    heldSince: now,
    pass: game.pass + 1,
    passedBy,
    refused: false,
});

const finalOf = (game: Game): Game => ({
    ...game,
    phase: 'final',
    explodesAt: null,
    nextAt: null,
    passedBy: null,
    refused: false,
});

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'begin':
            return game.phase === 'ready' ? light(game, action.now) : game;
        case 'pass':
            if (game.phase !== 'playing' || action.pass !== game.pass) return game;
            return handOver(game, nextSeat(game, game.holder), game.holder, action.now);
        case 'veto': {
            const { passedBy } = game;
            if (passedBy === null || action.pass !== game.pass) return game;
            if (game.phase === 'playing') {
                return { ...handOver(game, passedBy, null, action.now), refused: true };
            }
            // It blew up in the wrong hands: the hit goes to whoever slipped the bad answer in.
            if (game.phase === 'boom') {
                return {
                    ...handOver(game, passedBy, null, action.now),
                    refused: true,
                    victims: [...game.victims.slice(0, -1), passedBy],
                    nextAt: action.now + BOOM_MS,
                };
            }
            return game;
        }
        case 'explode':
            if (game.phase !== 'playing') return game;
            return {
                ...game,
                phase: 'boom',
                explodesAt: null,
                refused: false,
                victims: [...game.victims, game.holder],
                nextAt: action.now + BOOM_MS,
            };
        case 'next': {
            if (game.phase !== 'boom') return game;
            if (isOver(game)) return finalOf(game);
            const { deal } = action;
            return light(
                {
                    ...game,
                    turn: game.turn + 1,
                    round: game.round + 1,
                    nonce: deal.nonce,
                    prompt: deal.prompt,
                    fuseMs: deal.fuseMs,
                    holder: openerOf(game, game.holder),
                    pass: game.pass + 1,
                    usedSyllables: remember(game.usedSyllables, deal.prompt),
                },
                action.now,
            );
        }
        case 'skip': {
            if (game.phase !== 'ready' && game.phase !== 'playing') return game;
            if (action.pass !== game.pass) return game;
            const away = { ...game.away, [game.holder]: game.pass + 1 };
            const left: Game = { ...game, away };
            if (inPlay(left).length < 2) return finalOf(left);
            return handOver(left, nextSeat(left, game.holder), null, action.now);
        }
        case 'back': {
            if (game.phase === 'final' || !isAway(game, action.seat)) return game;
            const away = { ...game.away };
            delete away[action.seat];
            return { ...game, away };
        }
        case 'restart':
            return {
                ...createGame(game.players, game.rules, action.deal, action.now),
                turn: game.turn + 1,
                pass: game.pass + 1,
                usedSyllables: remember(game.usedSyllables, action.deal.prompt),
            };
    }
};

/* ------------------------------------------------------------------ the end */

export interface Standing {
    seat: number;
    name: string;
    hits: number;
    /** 1-based; equal results share it. */
    place: number;
    /** Round they were knocked out in, or null. */
    outAt: number | null;
    away: boolean;
}

/** Everybody, best first. Whoever left comes last: not being there is no way to win. */
export const standings = (table: Table): Standing[] => {
    const lines = table.players.map(({ seat, name }) => {
        const hits = hitsOf(table, seat);
        const out = isOut(table, seat);
        const away = !out && isAway(table, seat);
        const outAt = out ? table.victims.lastIndexOf(seat) + 1 : null;
        const merit = away
            ? Number.NEGATIVE_INFINITY
            : table.rules.lives === null
              ? -hits
              : (outAt ?? Number.POSITIVE_INFINITY);
        return { seat, name, hits, outAt, away, merit };
    });
    return lines
        .map(({ merit, ...line }) => ({
            ...line,
            place: lines.filter((other) => other.merit > merit).length + 1,
        }))
        .sort((a, b) => a.place - b.place || a.seat - b.seat);
};

export const winnersOf = (board: Standing[]): Standing[] =>
    board.filter(({ place, away }) => place === 1 && !away);

/** Last of those who stayed; nobody when they all did equally well. */
export const losersOf = (board: Standing[]): Standing[] => {
    const stayed = board.filter(({ away }) => !away);
    const last = stayed.at(-1)?.place ?? 1;
    return last === 1 ? [] : stayed.filter(({ place }) => place === last);
};

/* ------------------------------------------------------------------ wire format */

/** `pass` is the hand-over the phone was looking at: it says what the tap was about. */
export interface PhoneInput {
    nonce: string;
    pass: number;
    kind: 'pass' | 'veto' | 'back';
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Phones are untrusted: shape, range and that it belongs to THIS round. */
export const readInput = (value: unknown, nonce: string): PhoneInput | null =>
    isRecord(value) &&
    value.nonce === nonce &&
    isCount(value.pass) &&
    (value.kind === 'pass' || value.kind === 'veto' || value.kind === 'back')
        ? { nonce, pass: value.pass, kind: value.kind }
        : null;

/** What everybody may see. */
export interface BombaState extends Table {
    phase: Phase;
    rules: Omit<Rules, 'fuse'>;
    round: number;
    /** Where phones send whatever they have to say this round. */
    inputRound: number;
    nonce: string;
    /** Null until the bomb is lit, so nobody gets a head start. */
    prompt: Prompt | null;
    holder: number;
    heldSince: number;
    pass: number;
    passedBy: number | null;
    refused: boolean;
    vetoes: number;
    nextAt: number | null;
}

/** Field by field and never by spreading: the fuse must not slip out with the rest. */
export const toPublic = (game: Game, inputRound: number, vetoes: number): BombaState => ({
    phase: game.phase,
    players: game.players,
    rules: {
        mode: game.rules.mode,
        lives: game.rules.lives,
        rounds: game.rules.rounds,
        veto: game.rules.veto,
    },
    victims: game.victims,
    away: game.away,
    round: game.round,
    inputRound,
    nonce: game.nonce,
    prompt: game.phase === 'ready' ? null : game.prompt,
    holder: game.holder,
    heldSince: game.heldSince,
    pass: game.pass,
    passedBy: game.passedBy,
    refused: game.refused,
    vetoes,
    nextAt: game.nextAt,
});

/**
 * How fast the bomb ticks. It changes with every hand-over and has nothing to do with the fuse: a
 * bomb that hurried towards the end would be telling the time.
 */
export const tempoOf = (nonce: string, pass: number): number => {
    const tempos = [620, 480, 350];
    let hash = 0;
    for (const char of `${nonce}:${pass}`) {
        hash = Math.imul(hash ^ char.charCodeAt(0), 0x5bd1e995);
        hash ^= hash >>> 15;
    }
    return tempos[(hash >>> 0) % tempos.length];
};

/* ------------------------------------------------------------------ after a reload */

const isSeatOf = (players: LivePlayer[], value: unknown): value is number =>
    players.some((player) => player.seat === value);

const readPrompt = (value: unknown): Prompt | null => {
    if (!isRecord(value)) return null;
    const { kind, text, place } = value;
    if (typeof text !== 'string' || text.length === 0) return null;
    if (kind === 'category') return { kind, text };
    return kind === 'syllable' && (place === 'start' || place === 'end' || place === 'inside')
        ? { kind, text, place }
        : null;
};

const readRules = (value: unknown): Rules | null => {
    if (!isRecord(value)) return null;
    const { mode, lives, rounds, fuse, veto } = value;
    if (!isMode(mode) || !isFuse(fuse) || typeof veto !== 'boolean') return null;
    if (isCount(lives) && lives > 0 && rounds === null) return { mode, lives, rounds, fuse, veto };
    if (isCount(rounds) && rounds > 0 && lives === null) return { mode, lives, rounds, fuse, veto };
    return null;
};

/**
 * Rebuild a game from this device's storage, or null if any of it doesn't add up: starting again
 * is a nuisance, but a screen that crashes on every reload is worse.
 */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw)) return null;
    const { phase, turn, round, nonce, fuseMs, explodesAt, holder, heldSince, pass } = raw;
    const { players, passedBy, refused, nextAt, victims, usedSyllables } = raw;
    if (phase !== 'ready' && phase !== 'playing' && phase !== 'boom' && phase !== 'final') {
        return null;
    }
    if (!Array.isArray(players) || players.length === 0 || !players.every(isLivePlayer)) {
        return null;
    }
    const isSeat = (value: unknown): value is number => isSeatOf(players, value);
    const rules = readRules(raw.rules);
    const prompt = readPrompt(raw.prompt);
    if (!rules || !prompt || typeof nonce !== 'string' || nonce.length === 0) return null;
    if (!isCount(turn) || !isCount(round) || !isCount(pass) || !isCount(fuseMs)) return null;
    if (!isSeat(holder) || typeof heldSince !== 'number') return null;
    if (passedBy !== null && !isSeat(passedBy)) return null;
    if (!Array.isArray(victims) || !victims.every(isSeat)) return null;
    if (!isRecord(raw.away)) return null;
    const away: Record<number, number> = {};
    for (const [key, since] of Object.entries(raw.away)) {
        const seat = Number(key);
        if (!isSeat(seat) || !isCount(since)) return null;
        away[seat] = since;
    }
    if (!Array.isArray(usedSyllables)) return null;

    // What each phase can't do without: its own deadline, and no other.
    const lit = phase === 'playing' && typeof explodesAt === 'number' ? explodesAt : null;
    const due =
        (phase === 'ready' || phase === 'boom') && typeof nextAt === 'number' ? nextAt : null;
    if (phase === 'playing' && lit === null) return null;
    if ((phase === 'ready' || phase === 'boom') && due === null) return null;
    if (phase === 'boom' && victims.at(-1) !== holder) return null;

    return {
        phase,
        rules,
        players,
        turn,
        round,
        nonce,
        prompt,
        fuseMs,
        explodesAt: lit,
        holder,
        heldSince,
        pass,
        passedBy,
        refused: refused === true,
        nextAt: due,
        victims,
        away,
        usedSyllables: usedSyllables.filter((id): id is string => typeof id === 'string'),
    };
};

/* ------------------------------------------------------------------ dice */

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

export const randomFuse = (fuse: Fuse): number => {
    const [min, max] = FUSES[fuse];
    return min + Math.floor(Math.random() * (max - min + 1));
};

const randomSyllable = (used: readonly string[]): Prompt => {
    const fresh = SYLLABLES.filter((syllable) => !used.includes(syllableId(syllable)));
    return { kind: 'syllable', ...pick(fresh.length > 0 ? fresh : SYLLABLES) };
};

/**
 * A round's dice. `drawCategory` is only called when a category is wanted, because drawing one
 * spends it.
 */
export const rollDeal = ({
    rules,
    players,
    usedSyllables,
    drawCategory,
}: Pick<Game, 'rules' | 'players' | 'usedSyllables'> & {
    drawCategory: () => string | undefined;
}): Deal => {
    const wantsCategory = rules.mode === 'classic' || (rules.mode === 'mix' && Math.random() < 0.5);
    const category = wantsCategory ? drawCategory() : undefined;
    return {
        nonce: Math.random().toString(36).slice(2, 10),
        prompt:
            category === undefined
                ? randomSyllable(usedSyllables)
                : { kind: 'category', text: category },
        fuseMs: randomFuse(rules.fuse),
        starter: pick(players).seat,
    };
};
