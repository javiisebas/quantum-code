/**
 * Sin decirlo domain: describe a word to your team without saying it, or any of its forbidden
 * ones, against the clock, while the other team watches the same card on their phones.
 *
 * A turn is a hand of cards and a `Play` for each one seen so far. Three devices write on it at
 * once (the describer marks, any rival buzzes, the host pardons), so nothing here is "the current
 * card's answer": everything names its card, applying it twice changes nothing, and which card is on
 * is simply the first one without an outcome.
 *
 * Everything is pure: cards and nonces arrive inside the actions.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { MAX_FORBIDDEN, MAX_WORD_LENGTH, type Card } from './content';
import { AUTO, FREE, GOAL_POINTS, GOAL_ROUNDS, SETTING } from './manifest';

export type Team = 0 | 1;
export type Phase = 'setup' | 'ready' | 'play' | 'review' | 'final';
export type Mark = 'hit' | 'pass';
export type Outcome = Mark | 'buzz';

export const TEAMS = [0, 1] as const;
export const TEAM_NAMES = ['Equipo Azul', 'Equipo Naranja'] as const;
export const MIN_TEAM_SIZE = 2;

/** Cards the host holds when a turn starts. */
export const HAND_SIZE = 20;
/** Cards the phones hold beyond the one on show, so the next one never waits for the network. */
export const CARDS_AHEAD = 5;
/** With fewer than this left to see, the hand is topped up. Above `CARDS_AHEAD`, or it runs dry. */
export const LOW_HAND = 8;
/** How long a last-second answer may take to arrive from a phone. */
export const GRACE_MS = 1_200;

export const otherTeam = (team: Team): Team => (team === 0 ? 1 : 0);

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    seconds: number;
    /** Rounds to play. Null = enough for everybody to describe. Unused when playing to a score. */
    rounds: number | null;
    /** Points that end the game, or null when it is played to a number of rounds. */
    points: number | null;
    /** Passes per turn, or null for as many as they like. */
    passes: number | null;
    forbidden: number;
}

export const DEFAULT_RULES: Rules = {
    seconds: 60,
    rounds: null,
    points: null,
    passes: 3,
    forbidden: 5,
};

export const rulesFrom = (settings: { choice: (id: string) => string }): Rules => {
    const goal = settings.choice(SETTING.goal);
    const passes = settings.choice(SETTING.passes);
    return {
        seconds: Number(settings.choice(SETTING.seconds)),
        rounds:
            goal !== AUTO && goal.startsWith(GOAL_ROUNDS)
                ? Number(goal.slice(GOAL_ROUNDS.length))
                : null,
        points: goal.startsWith(GOAL_POINTS) ? Number(goal.slice(GOAL_POINTS.length)) : null,
        passes: passes === FREE ? null : Number(passes),
        forbidden: Number(settings.choice(SETTING.forbidden)),
    };
};

/** What has happened to one card. */
export interface Play {
    mark: Mark | null;
    buzzed: boolean;
    /** Times a buzz on it was undone. A buzz names this number, so an undone one stays undone. */
    pardons: number;
}

export interface Buzz {
    card: number;
    /** The card's `pardons` when the button was pressed. */
    attempt: number;
}

export interface Game {
    phase: Phase;
    rules: Rules;
    players: LivePlayer[];
    teams: Record<number, Team>;
    /** Never resets within a session, not even on a rematch: it names the channels. */
    turn: number;
    /** 1-based: a round is one turn for each team. */
    round: number;
    /** Identifies the turn: phones echo it, so an input from an older turn is never believed. */
    nonce: string;
    activeTeam: Team;
    /** How many times each team has described: rotates its describer. */
    teamTurns: [number, number];
    describer: LivePlayer;
    /** This turn's cards. The ones that never left the host open the next one. */
    hand: Card[];
    /** When the turn ends, in `serverNow()` time. */
    endsAt: number | null;
    plays: Play[];
    /** The turn as the table finally counts it, one per card seen. */
    review: Outcome[];
    /** The last correction taken from the describer's phone. */
    reviewRev: number;
    scores: [number, number];
    /** Words each describer got across, by seat. */
    hits: Record<number, number>;
    /** The one extra round that settles a tie. */
    tieBreak: boolean;
}

export type Action =
    | { type: 'start'; teams: Record<number, Team>; nonce: string; fresh: Card[] }
    | { type: 'go'; now: number }
    | { type: 'marks'; marks: (Mark | null)[]; pardons: number[] }
    | { type: 'buzz'; buzzes: Buzz[] }
    | { type: 'pardon'; card: number }
    | { type: 'topUp'; fresh: Card[] }
    | { type: 'close' }
    /** Without `rev` it comes from the host's own device, which needs no ordering. */
    | { type: 'review'; outcomes: Outcome[]; rev?: number }
    | { type: 'next'; nonce: string; fresh: Card[] }
    | { type: 'skip'; nonce: string; fresh: Card[] }
    | { type: 'restart' };

export const createGame = (players: LivePlayer[], rules: Rules = DEFAULT_RULES): Game => ({
    phase: 'setup',
    rules,
    players,
    teams: {},
    turn: 0,
    round: 0,
    nonce: '',
    activeTeam: 0,
    teamTurns: [0, 0],
    describer: players[0],
    hand: [],
    endsAt: null,
    plays: [],
    review: [],
    reviewRev: 0,
    scores: [0, 0],
    hits: {},
    tieBreak: false,
});

/* ------------------------------------------------------------------ teams */

export const teamMembers = (
    { players, teams }: Pick<Game, 'players' | 'teams'>,
    team: Team,
): LivePlayer[] => players.filter((player) => teams[player.seat] === team);

export const teamsAreValid = (players: LivePlayer[], teams: Record<number, Team>): boolean =>
    TEAMS.every((team) => teamMembers({ players, teams }, team).length >= MIN_TEAM_SIZE);

/** Rounds to play, or null when it is played to a score. Pairs go round twice. */
export const totalRounds = ({
    rules,
    players,
    teams,
}: Pick<Game, 'rules' | 'players' | 'teams'>): number | null => {
    if (rules.points !== null) return null;
    if (rules.rounds !== null) return rules.rounds;
    const biggest = Math.max(...TEAMS.map((team) => teamMembers({ players, teams }, team).length));
    return biggest <= 2 ? 4 : biggest;
};

/* ------------------------------------------------------------------ the cards of a turn */

const UNTOUCHED: Play = { mark: null, buzzed: false, pardons: 0 };

export const playAt = (plays: readonly Play[], card: number): Play => plays[card] ?? UNTOUCHED;

export const outcomeOf = (play: Play): Outcome | null => (play.buzzed ? 'buzz' : play.mark);

/** The card on show: the first without an outcome, which may be one that an undo brought back. */
export const currentCard = (plays: readonly Play[]): number => {
    const open = plays.findIndex((play) => outcomeOf(play) === null);
    return open === -1 ? plays.length : open;
};

/** The last card with an outcome, or -1. */
export const lastResolved = (plays: readonly Play[]): number =>
    plays.findLastIndex((play) => outcomeOf(play) !== null);

/** The furthest card anyone has seen. */
const lastSeen = (plays: readonly Play[]): number =>
    Math.max(currentCard(plays), lastResolved(plays));

export const outcomesOf = (plays: readonly Play[]): Outcome[] =>
    plays.flatMap((play) => outcomeOf(play) ?? []);

export const countOf = (outcomes: readonly Outcome[], wanted: Outcome): number =>
    outcomes.filter((outcome) => outcome === wanted).length;

export const pointsOf = (outcomes: readonly Outcome[]): number =>
    countOf(outcomes, 'hit') - countOf(outcomes, 'buzz');

/** A pass counts even if a late buzz landed on it, or undoing that buzz would exceed the limit. */
export const passesLeft = (plays: readonly Play[], limit: number | null): number | null =>
    limit === null
        ? null
        : Math.max(0, limit - plays.filter((play) => play.mark === 'pass').length);

/**
 * The turn with everything the describer has marked so far. Their phone runs the same function over
 * the public state, so what it shows ahead of the network is what the host will end up with.
 */
export const applyMarks = (
    plays: readonly Play[],
    { marks, pardons }: { marks: readonly (Mark | null)[]; pardons: readonly number[] },
    { cards, passes }: { cards: number; passes: number | null },
): Play[] => {
    let passed = 0;
    const length = Math.min(cards, Math.max(plays.length, marks.length));
    return Array.from({ length }, (_, card) => {
        const play = playAt(plays, card);
        const wanted = marks[card] ?? null;
        if (wanted === 'pass') passed += 1;
        const mark = wanted === 'pass' && passes !== null && passed > passes ? null : wanted;
        const pardoned = (pardons[card] ?? 0) > play.pardons;
        return {
            mark,
            buzzed: play.buzzed && !pardoned,
            pardons: pardoned ? pardons[card] : play.pardons,
        };
    });
};

const applyBuzz = (plays: Play[], { card, attempt }: Buzz, cards: number): Play[] => {
    const play = playAt(plays, card);
    if (card >= cards || card > lastSeen(plays)) return plays;
    if (play.buzzed || play.pardons !== attempt) return plays;
    return Array.from({ length: Math.max(plays.length, card + 1) }, (_, index) =>
        index === card ? { ...play, buzzed: true } : playAt(plays, index),
    );
};

/**
 * The part of the hand that has gone out to the describer and the rivals. It never shrinks within
 * a turn: `plays` keeps its length when a mark is undone.
 */
export const dealtCards = ({ hand, plays }: Pick<Game, 'hand' | 'plays'>): Card[] =>
    hand.slice(0, plays.length + 1 + CARDS_AHEAD);

/**
 * Cards that are still only on the host. The dealt ones are spent even if nobody saw them: the
 * rivals who hold them are the ones guessing in the next turn.
 */
const undealt = (game: Game): Card[] =>
    game.phase === 'setup' || game.phase === 'final'
        ? game.hand
        : game.hand.slice(dealtCards(game).length);

const withFresh = (hand: Card[], fresh: Card[]): Card[] => {
    const held = new Set(hand.map(({ word }) => word));
    return [...hand, ...fresh.filter(({ word }) => !held.has(word))];
};

/** How many cards to draw for the turn that `start`, `next` or `skip` opens. */
export const cardsWanted = (game: Game): number => Math.max(0, HAND_SIZE - undealt(game).length);

/* ------------------------------------------------------------------ the game */

const settledScores = ({ scores, activeTeam, review }: Game): [number, number] => {
    const next: [number, number] = [...scores];
    next[activeTeam] = Math.max(0, next[activeTeam] + pointsOf(review));
    return next;
};

/**
 * What follows the turn under review, or null when the game is over. It only ends after both teams
 * have described the same number of times, and a tie gets one more round and no more than one.
 */
export const afterTurn = (game: Game): { round: number; team: Team; tieBreak: boolean } | null => {
    const { round, activeTeam, tieBreak, rules } = game;
    if (activeTeam === 0) return { round, team: 1, tieBreak };
    if (tieBreak) return null;
    const [first, second] = settledScores(game);
    const rounds = totalRounds(game);
    const reached =
        rules.points !== null
            ? Math.max(first, second) >= rules.points
            : rounds !== null && round >= rounds;
    if (reached && first !== second) return null;
    return { round: round + 1, team: 0, tieBreak: reached };
};

const dealTurn = (game: Game, { team, nonce }: { team: Team; nonce: string }): Game => {
    const members = teamMembers(game, team);
    const teamTurns: [number, number] = [...game.teamTurns];
    const describer = members[teamTurns[team] % members.length];
    teamTurns[team] += 1;
    return {
        ...game,
        phase: 'ready',
        turn: game.turn + 1,
        nonce,
        activeTeam: team,
        teamTurns,
        describer,
        endsAt: null,
        plays: [],
        review: [],
        reviewRev: 0,
    };
};

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'start': {
            if (game.phase !== 'setup' || !teamsAreValid(game.players, action.teams)) return game;
            const hand = withFresh(game.hand, action.fresh);
            return dealTurn(
                { ...game, teams: action.teams, round: 1, hand },
                { team: 0, nonce: action.nonce },
            );
        }
        case 'go':
            if (game.phase !== 'ready') return game;
            return { ...game, phase: 'play', endsAt: action.now + game.rules.seconds * 1_000 };
        case 'marks':
            if (game.phase !== 'play') return game;
            return {
                ...game,
                plays: applyMarks(game.plays, action, {
                    cards: game.hand.length,
                    passes: game.rules.passes,
                }),
            };
        case 'buzz': {
            if (game.phase !== 'play') return game;
            const plays = action.buzzes.reduce(
                (current, buzz) => applyBuzz(current, buzz, game.hand.length),
                game.plays,
            );
            return plays === game.plays ? game : { ...game, plays };
        }
        case 'pardon':
            if (game.phase !== 'play' || !playAt(game.plays, action.card).buzzed) return game;
            return {
                ...game,
                plays: game.plays.map((play, card) =>
                    card === action.card
                        ? { ...play, buzzed: false, pardons: play.pardons + 1 }
                        : play,
                ),
            };
        case 'topUp': {
            if (game.phase !== 'play') return game;
            const hand = withFresh(game.hand, action.fresh);
            return hand.length === game.hand.length ? game : { ...game, hand };
        }
        case 'close': {
            if (game.phase !== 'play') return game;
            const seen = Math.min(game.hand.length, lastSeen(game.plays) + 1);
            return {
                ...game,
                phase: 'review',
                endsAt: null,
                // The card the clock caught them on is listed too: it is the one they argue about.
                review: Array.from(
                    { length: seen },
                    (_, card) => outcomeOf(playAt(game.plays, card)) ?? 'pass',
                ),
            };
        }
        case 'review':
            if (game.phase !== 'review' || action.outcomes.length !== game.review.length) {
                return game;
            }
            if (action.rev !== undefined && action.rev <= game.reviewRev) return game;
            return {
                ...game,
                review: action.outcomes,
                reviewRev: action.rev ?? game.reviewRev,
            };
        case 'next': {
            if (game.phase !== 'review') return game;
            const next = afterTurn(game);
            const { seat } = game.describer;
            const settled: Game = {
                ...game,
                scores: settledScores(game),
                hits: {
                    ...game.hits,
                    [seat]: (game.hits[seat] ?? 0) + countOf(game.review, 'hit'),
                },
                hand: withFresh(undealt(game), action.fresh),
            };
            if (!next) return { ...settled, phase: 'final' };
            return dealTurn(
                { ...settled, round: next.round, tieBreak: next.tieBreak },
                { team: next.team, nonce: action.nonce },
            );
        }
        case 'skip':
            if (game.phase !== 'ready') return game;
            return dealTurn(
                { ...game, hand: withFresh(undealt(game), action.fresh) },
                { team: game.activeTeam, nonce: action.nonce },
            );
        case 'restart':
            return {
                ...createGame(game.players, game.rules),
                turn: game.turn,
                teams: game.teams,
                hand: undealt(game),
            };
    }
};

/** The winning team, or null on a tie. */
export const winnerOf = ([first, second]: readonly [number, number]): Team | null =>
    first === second ? null : first > second ? 0 : 1;

/** Whoever got the most words across, all of them if several did. */
export const bestDescribers = ({
    players,
    hits,
}: Pick<Game, 'players' | 'hits'>): { names: string[]; hits: number } | null => {
    const most = Math.max(0, ...players.map(({ seat }) => hits[seat] ?? 0));
    if (most === 0) return null;
    return {
        names: players.filter(({ seat }) => hits[seat] === most).map(({ name }) => name),
        hits: most,
    };
};

/** What a tap in the summary turns an outcome into. */
export const nextOutcome = (outcome: Outcome): Outcome =>
    outcome === 'hit' ? 'pass' : outcome === 'pass' ? 'buzz' : 'hit';

/* ------------------------------------------------------------------ wire format */

/** Steps of a session, three per turn: what `session.bucket` turns into a channel. */
export const stepOf = (turn: number, phase: Phase): number =>
    turn * 3 + (phase === 'play' ? 1 : phase === 'review' ? 2 : 0);

/** What the describer and the rivals see, and nobody else until the turn is over. */
export interface TurnSecret {
    nonce: string;
    cards: Card[];
}

export type PhoneInput =
    | { kind: 'go'; nonce: string }
    /** Everything marked in the turn, not the last tap: a lost send costs nothing. */
    | { kind: 'marks'; nonce: string; marks: (Mark | null)[]; pardons: number[] }
    | { kind: 'buzz'; nonce: string; buzzes: Buzz[] }
    | { kind: 'review'; nonce: string; rev: number; outcomes: Outcome[]; done: boolean };

type InputOf<K extends PhoneInput['kind']> = Extract<PhoneInput, { kind: K }>;

/** No turn gets near this many cards; it only bounds what a phone can make the host chew on. */
const MAX_ENTRIES = 200;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;
const isMark = (value: unknown): value is Mark => value === 'hit' || value === 'pass';
const isMarkOrNull = (value: unknown): value is Mark | null => value === null || isMark(value);
const isOutcome = (value: unknown): value is Outcome => isMark(value) || value === 'buzz';
const isTeam = (value: unknown): value is Team => value === 0 || value === 1;
const isBuzz = (value: unknown): value is Buzz =>
    isRecord(value) && isCount(value.card) && isCount(value.attempt);

const isListOf = <V>(value: unknown, accepts: (entry: unknown) => entry is V): value is V[] =>
    Array.isArray(value) && value.length <= MAX_ENTRIES && value.every(accepts);

/** Phones are untrusted: every reader checks shape and that it belongs to THIS turn. */
export const readGo = (value: unknown, nonce: string): boolean =>
    isRecord(value) && value.kind === 'go' && value.nonce === nonce;

export const readMarks = (value: unknown, nonce: string): InputOf<'marks'> | null =>
    isRecord(value) &&
    value.kind === 'marks' &&
    value.nonce === nonce &&
    isListOf(value.marks, isMarkOrNull) &&
    isListOf(value.pardons, isCount)
        ? { kind: 'marks', nonce, marks: value.marks, pardons: value.pardons }
        : null;

export const readBuzzes = (value: unknown, nonce: string): Buzz[] =>
    isRecord(value) &&
    value.kind === 'buzz' &&
    value.nonce === nonce &&
    isListOf(value.buzzes, isBuzz)
        ? value.buzzes.map(({ card, attempt }) => ({ card, attempt }))
        : [];

export const readReview = (value: unknown, nonce: string): InputOf<'review'> | null =>
    isRecord(value) &&
    value.kind === 'review' &&
    value.nonce === nonce &&
    isCount(value.rev) &&
    isListOf(value.outcomes, isOutcome)
        ? {
              kind: 'review',
              nonce,
              rev: value.rev,
              outcomes: value.outcomes,
              done: value.done === true,
          }
        : null;

/** What everybody may see. The words join it only once the turn is over. */
export interface SinDecirloState {
    phase: Phase;
    players: LivePlayer[];
    teams: Record<number, Team>;
    nonce: string;
    round: number;
    /** Null when it is played to a score. */
    totalRounds: number | null;
    /** Points that end the game, or null when it is played to a number of rounds. */
    goal: number | null;
    tieBreak: boolean;
    activeTeam: Team;
    describer: LivePlayer;
    seconds: number;
    passes: number | null;
    endsAt: number | null;
    /** Where phones send what this phase asks of them. */
    inputRound: number;
    /** Where the describer and the rivals find this turn's cards. */
    secretRound: number;
    plays: Play[];
    review: { word: string; outcome: Outcome }[];
    reviewRev: number;
    scores: [number, number];
    hits: Record<number, number>;
}

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['setup', 'ready', 'play', 'review', 'final'];
const isPhase = (value: unknown): value is Phase => PHASES.some((phase) => phase === value);
const isPlay = (value: unknown): value is Play =>
    isRecord(value) &&
    isMarkOrNull(value.mark) &&
    typeof value.buzzed === 'boolean' &&
    isCount(value.pardons);
const isWord = (value: unknown): value is string =>
    typeof value === 'string' && value.length > 0 && value.length <= MAX_WORD_LENGTH;
const isCard = (value: unknown): value is Card =>
    isRecord(value) &&
    isWord(value.word) &&
    Array.isArray(value.forbidden) &&
    value.forbidden.length > 0 &&
    value.forbidden.length <= MAX_FORBIDDEN &&
    value.forbidden.every(isWord);
const isPair = (value: unknown): value is [number, number] =>
    Array.isArray(value) && value.length === 2 && value.every(isCount);
const isPositive = (value: unknown): value is number => isCount(value) && value > 0;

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

const readRules = (value: unknown): Rules | null => {
    if (!isRecord(value)) return null;
    const { seconds, rounds, points, passes, forbidden } = value;
    if (!isPositive(seconds) || !isPositive(forbidden)) return null;
    if (rounds !== null && !isPositive(rounds)) return null;
    if (points !== null && !isPositive(points)) return null;
    if (passes !== null && !isCount(passes)) return null;
    return { seconds, rounds, points, passes, forbidden };
};

/**
 * Rebuild a game from this device's storage, or null if any of it doesn't add up: starting again
 * is a nuisance, but a screen that crashes on every reload is worse.
 */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw) || !isPhase(raw.phase)) return null;
    const { phase, players, turn, round, nonce, activeTeam, teamTurns, endsAt } = raw;
    const { hand, plays, review, reviewRev, scores } = raw;
    if (!Array.isArray(players) || players.length === 0 || !players.every(isLivePlayer)) {
        return null;
    }
    const seat = isRecord(raw.describer) ? raw.describer.seat : null;
    const describer = players.find((player) => player.seat === seat);
    const rules = readRules(raw.rules);
    const teams = readRecord(raw.teams, isTeam);
    const hits = readRecord(raw.hits, isCount);
    if (!describer || !rules || !teams || !hits) return null;
    if (!isCount(turn) || !isCount(round) || !isCount(reviewRev)) return null;
    if (typeof nonce !== 'string' || !isTeam(activeTeam)) return null;
    if (!isPair(teamTurns) || !isPair(scores)) return null;
    if (endsAt !== null && typeof endsAt !== 'number') return null;
    if (!Array.isArray(hand) || !hand.every(isCard)) return null;
    if (!isListOf(plays, isPlay) || !isListOf(review, isOutcome)) return null;
    // What each phase can't do without.
    if (phase !== 'setup' && (!nonce || !teamsAreValid(players, teams))) return null;
    if ((phase === 'play') !== (endsAt !== null)) return null;
    if ((phase === 'ready' || phase === 'play') && hand.length === 0) return null;
    if (phase === 'review' && (review.length === 0 || review.length > hand.length)) return null;

    return {
        phase,
        rules,
        players,
        teams,
        turn,
        round,
        nonce,
        activeTeam,
        teamTurns,
        describer,
        hand,
        endsAt,
        plays,
        review,
        reviewRev,
        scores,
        hits,
        tieBreak: raw.tieBreak === true,
    };
};

/* ------------------------------------------------------------------ dice */

export const newNonce = (): string => Math.random().toString(36).slice(2, 10);

/** Split the table in two random halves. */
export const randomTeams = (players: LivePlayer[]): Record<number, Team> => {
    const pool = players.slice();
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return Object.fromEntries(
        pool.map((player, index): [number, Team] => [player.seat, index % 2 === 0 ? 0 : 1]),
    );
};
