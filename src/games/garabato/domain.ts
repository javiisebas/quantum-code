/**
 * Garabato: everyone draws an absurd phrase, then each drawing gets a round of its own. All but its
 * artist invent a title for it, the real one is shuffled among them, and the table votes.
 *
 * Everything here is pure: dice and clock come inside the actions, so every rule can be tested
 * without a component.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { AUTO, SETTING } from './manifest';
import { decodeSketch } from './sketch';

/** `blank`: a round in which nobody drew anything. */
export type Phase = 'draw' | 'title' | 'vote' | 'reveal' | 'blank' | 'final';

/** To invent a title, and to vote. */
const ANSWER_SECONDS = 60;
/** What is left on the clock once the host hurries the table. */
export const HURRY_MS = 10_000;
export const MAX_TITLE_LENGTH = 70;
/** With fewer titles than this, the phrase the artist turned down joins as a decoy. */
export const MIN_OPTIONS = 4;
/** Phases in a row without a sign of life before the table stops waiting for somebody. */
const PATIENCE = 2;

export const POINTS = {
    /** Finding the real title. */
    found: 3,
    /** To whoever wrote a false one, for each person who believed it. */
    fooled: 2,
    /** To the artist, for each person who found the real one. */
    understood: 2,
    /** For each heart. */
    like: 1,
} as const;

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    drawSeconds: number;
    totalRounds: number;
}

export const rulesFrom = (
    settings: { choice: (id: string) => string },
    playerCount: number,
): Rules => {
    const rounds = settings.choice(SETTING.rounds);
    return {
        drawSeconds: Number(settings.choice(SETTING.drawTime)),
        totalRounds: rounds === AUTO ? (playerCount <= 4 ? 2 : 1) : Number(rounds),
    };
};

/** The two phrases each seat can choose from. */
export type Hands = Record<number, [string, string]>;

export interface Sketch {
    id: string;
    artist: number;
    title: string;
    /** The phrase the artist did not choose. Nobody else has seen it. */
    decoy: string;
    /** See `sketch.ts`. */
    strokes: string;
}

export interface Option {
    id: number;
    text: string;
    /** Who wrote it: several when they thought of the same, nobody for the real one and decoys. */
    authors: number[];
    real: boolean;
}

export interface Verdict {
    /** Voter → option. */
    votes: Record<number, number>;
    /** Who gave the heart → option. */
    likes: Record<number, number>;
    gained: Record<number, number>;
}

/** The invented title with most hearts so far. */
export interface Favourite {
    title: string;
    authors: number[];
    likes: number;
}

export interface Game {
    phase: Phase;
    rules: Rules;
    players: LivePlayer[];
    /** Random, one per game: with `step`, it makes the nonce of each phase. */
    seed: string;
    /** Goes up on every change of phase and never resets, not even on a rematch. */
    step: number;
    round: number;
    hands: Hands;
    /** Every drawing of the game, in the order they are shown. */
    sketches: Sketch[];
    /** The one on show; −1 before the first. */
    current: number;
    /** Where this round's drawings start. */
    roundStart: number;
    /** In `serverNow()` time. */
    endsAt: number | null;
    hurried: boolean;
    options: Option[];
    verdict: Verdict | null;
    scores: Record<number, number>;
    /** Phases in a row each seat has let go by. */
    missed: Record<number, number>;
    favourite: Favourite | null;
}

export type Move =
    | { type: 'closeDraw'; drawings: Record<number, DrawInput> }
    | { type: 'closeTitle'; options: Option[] }
    | { type: 'closeVote'; votes: Record<number, number>; likes: Record<number, number> }
    | { type: 'hurry' }
    | { type: 'next'; hands: Hands | null }
    | { type: 'restart'; hands: Hands; seed: string };

/** `step` names the phase it was decided in: a late one must not touch the next. */
export type Action = Move & { step: number; now: number };

const limitOf = (phase: Phase, rules: Rules): number | null =>
    phase === 'draw'
        ? rules.drawSeconds * 1_000
        : phase === 'title' || phase === 'vote'
          ? ANSWER_SECONDS * 1_000
          : null;

/** Full length of the clock of this phase, or 0 when it has none. */
export const clockOf = (game: Pick<Game, 'phase' | 'rules'>): number =>
    limitOf(game.phase, game.rules) ?? 0;

const enter = (game: Game, phase: Phase, now: number, change: Partial<Game> = {}): Game => {
    const limit = limitOf(phase, game.rules);
    return {
        ...game,
        ...change,
        phase,
        step: game.step + 1,
        endsAt: limit === null ? null : now + limit,
        hurried: false,
    };
};

export const createGame = ({
    players,
    rules,
    hands,
    seed,
    now,
    step = 0,
}: {
    players: LivePlayer[];
    rules: Rules;
    hands: Hands;
    seed: string;
    now: number;
    step?: number;
}): Game => ({
    phase: 'draw',
    rules,
    players,
    seed,
    step,
    round: 1,
    hands,
    sketches: [],
    current: -1,
    roundStart: 0,
    endsAt: now + rules.drawSeconds * 1_000,
    hurried: false,
    options: [],
    verdict: null,
    scores: {},
    missed: {},
    favourite: null,
});

export const nonceOf = (game: Pick<Game, 'seed' | 'step'>): string => `${game.seed}.${game.step}`;

export const sketchOf = (game: Pick<Game, 'sketches' | 'current'>): Sketch | null =>
    game.sketches[game.current] ?? null;

/** Everyone draws; after that, everyone but the artist. */
export const answerersOf = (game: Pick<Game, 'players' | 'phase' | 'sketches' | 'current'>) => {
    const artist = game.phase === 'draw' ? null : sketchOf(game)?.artist;
    return game.players.filter((player) => player.seat !== artist);
};

/** Seats that have stopped answering: they can play, but nobody waits for them. */
export const awayOf = (game: Pick<Game, 'missed'>): number[] =>
    Object.keys(game.missed)
        .map(Number)
        .filter((seat) => game.missed[seat] >= PATIENCE);

/** Whether everybody the table waits for is ready. With nobody left to wait for, the clock rules. */
export const allReady = (game: Game, ready: readonly number[]): boolean => {
    const away = awayOf(game);
    const awaited = answerersOf(game).filter(({ seat }) => !away.includes(seat));
    return awaited.length > 0 && awaited.every(({ seat }) => ready.includes(seat));
};

const countMissed = (game: Game, answered: readonly number[]): Record<number, number> => {
    const missed = { ...game.missed };
    for (const { seat } of answerersOf(game)) {
        missed[seat] = answered.includes(seat) ? 0 : (missed[seat] ?? 0) + 1;
    }
    return missed;
};

/** What comes after the drawing on show. */
export const followingOf = (
    game: Pick<Game, 'current' | 'sketches' | 'round' | 'rules'>,
): 'sketch' | 'round' | 'final' =>
    game.current + 1 < game.sketches.length
        ? 'sketch'
        : game.round < game.rules.totalRounds
          ? 'round'
          : 'final';

export const scoreVotes = (
    options: readonly Option[],
    artist: number,
    votes: Record<number, number>,
    likes: Record<number, number>,
): Record<number, number> => {
    const gained: Record<number, number> = {};
    const give = (seat: number, points: number) => {
        gained[seat] = (gained[seat] ?? 0) + points;
    };
    const optionOf = (id: number) => options.find((option) => option.id === id);
    for (const [voter, id] of Object.entries(votes)) {
        const option = optionOf(id);
        if (option?.real) {
            give(Number(voter), POINTS.found);
            give(artist, POINTS.understood);
        }
        option?.authors.forEach((author) => give(author, POINTS.fooled));
    }
    for (const id of Object.values(likes)) {
        optionOf(id)?.authors.forEach((author) => give(author, POINTS.like));
    }
    return gained;
};

export const countOf = (choices: Record<number, number>, id: number): number =>
    Object.values(choices).filter((choice) => choice === id).length;

/** The best-loved title, old or new. The first to get that many hearts keeps the place. */
const favouriteOf = (game: Game, likes: Record<number, number>): Favourite | null =>
    game.options.reduce<Favourite | null>((best, option) => {
        const count = countOf(likes, option.id);
        return option.authors.length > 0 && count > (best?.likes ?? 0)
            ? { title: option.text, authors: option.authors, likes: count }
            : best;
    }, game.favourite);

export const reducer = (game: Game, action: Action): Game => {
    if (action.step !== game.step) return game;
    const { now } = action;
    switch (action.type) {
        case 'closeDraw': {
            if (game.phase !== 'draw') return game;
            const { players, hands, seed, round } = game;
            const drawn = players.flatMap(({ seat }): Sketch[] => {
                const drawing = action.drawings[seat];
                const hand = hands[seat];
                if (!drawing || !hand || drawing.strokes === '') return [];
                return [
                    {
                        id: `${seed}-${round}-${seat}`,
                        artist: seat,
                        title: hand[drawing.card],
                        decoy: hand[drawing.card === 0 ? 1 : 0],
                        strokes: drawing.strokes,
                    },
                ];
            });
            // Each round opens with somebody else.
            const turn = drawn.length > 0 ? (round - 1) % drawn.length : 0;
            const missed = countMissed(game, Object.keys(action.drawings).map(Number));
            if (drawn.length === 0) return enter(game, 'blank', now, { missed });
            return enter(game, 'title', now, {
                missed,
                sketches: [...game.sketches, ...drawn.slice(turn), ...drawn.slice(0, turn)],
                current: game.current + 1,
                roundStart: game.current + 1,
            });
        }
        case 'closeTitle': {
            if (game.phase !== 'title') return game;
            const { options } = action;
            const writers = options.flatMap((option) => option.authors);
            return enter(game, 'vote', now, { options, missed: countMissed(game, writers) });
        }
        case 'closeVote': {
            const sketch = sketchOf(game);
            if (game.phase !== 'vote' || !sketch) return game;
            const { votes, likes } = action;
            const gained = scoreVotes(game.options, sketch.artist, votes, likes);
            const scores = { ...game.scores };
            for (const [seat, points] of Object.entries(gained)) {
                scores[Number(seat)] = (scores[Number(seat)] ?? 0) + points;
            }
            return enter(game, 'reveal', now, {
                verdict: { votes, likes, gained },
                scores,
                missed: countMissed(game, Object.keys({ ...votes, ...likes }).map(Number)),
                favourite: favouriteOf(game, likes),
            });
        }
        case 'hurry':
            if (game.endsAt === null) return game;
            return { ...game, hurried: true, endsAt: Math.min(game.endsAt, now + HURRY_MS) };
        case 'next': {
            if (game.phase !== 'reveal' && game.phase !== 'blank') return game;
            const clean = { options: [], verdict: null };
            const following = followingOf(game);
            if (following === 'sketch') {
                return enter(game, 'title', now, { ...clean, current: game.current + 1 });
            }
            if (following === 'final') return enter(game, 'final', now, clean);
            if (!action.hands) return game;
            return enter(game, 'draw', now, {
                ...clean,
                hands: action.hands,
                round: game.round + 1,
            });
        }
        case 'restart':
            if (game.phase !== 'final') return game;
            return createGame({
                players: game.players,
                rules: game.rules,
                hands: action.hands,
                seed: action.seed,
                now,
                step: game.step + 1,
            });
    }
};

/* ------------------------------------------------------------------ titles */

/**
 * A title as everybody sees it. The real one must not stand out, so the marks a phone keyboard
 * leaves (capitals, quotes, a full stop) come out the same in all of them.
 */
export const tidyTitle = (raw: string): string => {
    const text = raw
        .replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ')
        .replace(/^[\s"'«»“”.]+|[\s"'«»“”.]+$/gu, '')
        .slice(0, MAX_TITLE_LENGTH)
        .trim();
    const shouted = /\p{Lu}{2}/u.test(text) && text === text.toLocaleUpperCase('es');
    const calm = shouted ? text.toLocaleLowerCase('es') : text;
    return calm.charAt(0).toLocaleUpperCase('es') + calm.slice(1);
};

const ARTICLES = /^(un|una|unos|unas|el|la|los|las) /;

/** Two titles are the same when only accents, punctuation or the first article change. */
const essenceOf = (title: string): string =>
    title
        .toLocaleLowerCase('es')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
        .replace(ARTICLES, '');

export const sameTitle = (a: string, b: string): boolean => essenceOf(a) === essenceOf(b);

export const shuffle = <T>(items: readonly T[], random: () => number = Math.random): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

/**
 * The titles to vote on. They are numbered after shuffling, so an id says nothing about which one
 * is real. Two players who thought of the same share it.
 */
export const mixOptions = (
    sketch: Pick<Sketch, 'title' | 'decoy'>,
    titles: Record<number, string>,
    random: () => number = Math.random,
): Option[] => {
    const mixed: Omit<Option, 'id'>[] = [
        { text: tidyTitle(sketch.title), authors: [], real: true },
    ];
    for (const [key, text] of Object.entries(titles)) {
        const same = mixed.find((option) => sameTitle(option.text, text));
        if (!same) mixed.push({ text, authors: [Number(key)], real: false });
        else if (!same.real) same.authors.push(Number(key));
    }
    const decoy = tidyTitle(sketch.decoy);
    if (mixed.length < MIN_OPTIONS && !mixed.some((option) => sameTitle(option.text, decoy))) {
        mixed.push({ text: decoy, authors: [], real: false });
    }
    return shuffle(mixed, random).map((option, id) => ({ ...option, id }));
};

/** Deal two phrases to each player. `cards` holds two per player; a shorter deck repeats. */
export const dealHands = (players: readonly LivePlayer[], cards: readonly string[]): Hands =>
    Object.fromEntries(
        players.map(({ seat }, index): [number, [string, string]] => [
            seat,
            [
                cards[index % cards.length] ?? '',
                cards[(index + players.length) % cards.length] ?? '',
            ],
        ]),
    );

/* ------------------------------------------------------------------ wire format */

export interface DrawInput {
    nonce: string;
    /** Which of the two phrases it is. */
    card: 0 | 1;
    strokes: string;
    /** False for a draft, sent in case the phone does not come back. */
    done: boolean;
}
export interface TitleInput {
    nonce: string;
    title: string;
}
export interface VoteInput {
    nonce: string;
    vote: number | null;
    like: number | null;
}
/** At the end: a drawing this phone did not see go by. */
export interface PictureInput {
    nonce: string;
    want: string;
}
export type PhoneInput = DrawInput | TitleInput | VoteInput | PictureInput;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Phones are untrusted: every reader checks shape, range and that it belongs to THIS phase. */
export const readDrawing = (value: unknown, nonce: string): DrawInput | null =>
    isRecord(value) &&
    value.nonce === nonce &&
    (value.card === 0 || value.card === 1) &&
    typeof value.strokes === 'string' &&
    decodeSketch(value.strokes) !== null
        ? { nonce, card: value.card, strokes: value.strokes, done: value.done === true }
        : null;

export const readTitle = (value: unknown, nonce: string): string | null => {
    if (!isRecord(value) || value.nonce !== nonce || typeof value.title !== 'string') return null;
    // Nothing to compare in a title of emojis or dots, and nothing to read either.
    return essenceOf(value.title) === '' ? null : tidyTitle(value.title);
};

/** What `seat` may choose: any title but their own. */
export const canChoose = (options: readonly Option[], seat: number, id: unknown): id is number =>
    options.some((option) => option.id === id && !option.authors.includes(seat));

export const readVote = (
    value: unknown,
    nonce: string,
    { options, seat, artist }: { options: readonly Option[]; seat: number; artist: number },
): Omit<VoteInput, 'nonce'> | null => {
    if (!isRecord(value) || value.nonce !== nonce) return null;
    const vote = seat !== artist && canChoose(options, seat, value.vote) ? value.vote : null;
    const like = canChoose(options, seat, value.like) ? value.like : null;
    return vote === null && like === null ? null : { vote, like };
};

export const readWant = (value: unknown, nonce: string): string | null =>
    isRecord(value) && value.nonce === nonce && typeof value.want === 'string' ? value.want : null;

/** What only one phone receives, for the phase its nonce names. */
export type PhoneSecret = { nonce: string } & (
    | { kind: 'draw'; hand: [string, string] }
    /** The artist looks on as the titles come in. */
    | { kind: 'artist'; phrase: string; titles: string[] }
    /** `taken`: the title sent is the real one, and another is needed. */
    | { kind: 'title'; title: string | null; taken: string | null }
    /** Their own title, which they can't choose, and what they have voted so far. */
    | { kind: 'vote'; mine: number | null; vote: number | null; like: number | null }
    | { kind: 'picture'; id: string; strokes: string }
);

/** What everybody may see. Who wrote what, and which one is real, only join it at `reveal`. */
export interface GarabatoState {
    phase: Phase;
    players: LivePlayer[];
    round: number;
    totalRounds: number;
    /** Where phones send what this phase asks of them, and where they find their secret. */
    inputRound: number;
    nonce: string;
    endsAt: number | null;
    clockMs: number;
    /** The drawing on show, and only that one. */
    sketch: { id: string; artist: number; strokes: string; index: number; count: number } | null;
    /** Seats that have done their part. */
    ready: number[];
    away: number[];
    choices: { id: number; text: string }[];
    reveal: (Verdict & { options: Option[] }) | null;
    scores: Record<number, number>;
    /** At the end, every drawing without its strokes. */
    gallery: { id: string; artist: number; title: string }[];
    favourite: Favourite | null;
}

/* ------------------------------------------------------------------ results */

export interface Standing {
    id: number;
    name: string;
    score: number;
}

/** The scoreboard, highest first. */
export const standings = (game: Pick<Game, 'players' | 'scores'>): Standing[] =>
    game.players
        .map(({ seat, name }) => ({ id: seat, name, score: game.scores[seat] ?? 0 }))
        .sort((a, b) => b.score - a.score || a.id - b.id);

/** 1-based place, shared by equal scores. */
export const rankOf = (board: readonly Standing[], id: number): number => {
    const mine = board.find((line) => line.id === id);
    return mine ? board.filter((line) => line.score > mine.score).length + 1 : 0;
};

/** Whoever leads, unless nobody has scored. */
export const leadersOf = (board: readonly Standing[]): Standing[] =>
    board.filter((line) => line.score > 0 && line.score === board[0].score);

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['draw', 'title', 'vote', 'reveal', 'blank', 'final'];
const isPhase = (value: unknown): value is Phase => PHASES.some((phase) => phase === value);
const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isSeats = (value: unknown): value is number[] => Array.isArray(value) && value.every(isCount);
const isHand = (value: unknown): value is [string, string] =>
    Array.isArray(value) && value.length === 2 && value.every(isText);

const isSketch = (value: unknown): value is Sketch =>
    isRecord(value) &&
    isText(value.id) &&
    isCount(value.artist) &&
    isText(value.title) &&
    isText(value.decoy) &&
    isText(value.strokes) &&
    decodeSketch(value.strokes) !== null;

const isOption = (value: unknown): value is Option =>
    isRecord(value) &&
    isCount(value.id) &&
    isText(value.text) &&
    isSeats(value.authors) &&
    typeof value.real === 'boolean';

const isFavourite = (value: unknown): value is Favourite =>
    isRecord(value) && isText(value.title) && isSeats(value.authors) && isCount(value.likes);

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
    isCount(value.drawSeconds) &&
    value.drawSeconds > 0 &&
    isCount(value.totalRounds) &&
    value.totalRounds > 0
        ? { drawSeconds: value.drawSeconds, totalRounds: value.totalRounds }
        : null;

const readVerdict = (value: unknown): Verdict | null => {
    if (!isRecord(value)) return null;
    const votes = readRecord(value.votes, isCount);
    const likes = readRecord(value.likes, isCount);
    const gained = readRecord(value.gained, isCount);
    return votes && likes && gained ? { votes, likes, gained } : null;
};

/** Rebuild a game from this device's storage, or null if any of it doesn't add up. */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw) || !isPhase(raw.phase)) return null;
    const { phase, players, seed, step, round, sketches, current, roundStart, options } = raw;
    if (!Array.isArray(players) || players.length === 0 || !players.every(isLivePlayer)) {
        return null;
    }
    const rules = readRules(raw.rules);
    const hands = readRecord(raw.hands, isHand);
    const scores = readRecord(raw.scores, isCount);
    const missed = readRecord(raw.missed, isCount);
    if (!rules || !hands || !scores || !missed || !isText(seed)) return null;
    if (!isCount(step) || !isCount(round) || !isCount(roundStart)) return null;
    if (!Array.isArray(sketches) || !sketches.every(isSketch)) return null;
    if (!Array.isArray(options) || !options.every(isOption)) return null;
    if (current !== -1 && (!isCount(current) || current >= sketches.length)) return null;
    if (raw.favourite !== null && !isFavourite(raw.favourite)) return null;

    const verdict = readVerdict(raw.verdict);
    const timed = limitOf(phase, rules) !== null;
    const endsAt = typeof raw.endsAt === 'number' && timed ? raw.endsAt : null;
    // What each phase can't do without.
    if (timed && endsAt === null) return null;
    if (phase === 'draw' && !players.every(({ seat }) => hands[seat])) return null;
    if ((phase === 'title' || phase === 'vote' || phase === 'reveal') && current === -1) {
        return null;
    }
    if ((phase === 'vote' || phase === 'reveal') && !options.some((option) => option.real)) {
        return null;
    }
    if (phase === 'reveal' && !verdict) return null;

    return {
        phase,
        rules,
        players,
        seed,
        step,
        round,
        hands,
        sketches,
        current,
        roundStart,
        endsAt,
        hurried: raw.hurried === true,
        options,
        verdict,
        scores,
        missed,
        favourite: raw.favourite,
    };
};
