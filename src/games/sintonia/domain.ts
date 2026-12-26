/**
 * Sintonía ("¿estáis en la misma onda?") domain — Wavelength on the live channel.
 *
 * A turn: the psychic picks one of two spectrum cards, sees a hidden target on it and gives ONE
 * clue; the guessers move the needle ON THEIR OWN PHONES; the closer to the target, the more
 * points. Two ways to play it:
 *
 *  - `teams` — the real rules. The guessing team's needle is the MEDIAN of its phones (one loud
 *    player can't drag it), then the other team bets which side of it the target is on.
 *  - `solo`  — everyone guesses in secret and scores alone; the psychic earns the table's average,
 *    so a good clue pays and a wilfully obscure one doesn't.
 *
 * Everything here is pure: the reducer never rolls dice, so randomness arrives inside the actions
 * as a `Deal` and every rule can be tested without a component.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import type { Spectrum } from './content';
import { AUTO, OFF, SETTING } from './manifest';

export type Mode = 'solo' | 'teams';
export type Team = 0 | 1;
export type Side = 'left' | 'right';
export type Phase = 'setup' | 'clue' | 'guess' | 'bet' | 'reveal' | 'final';

/** Half-width of each scoring band, in dial units (0–100): five equal wedges of 6. */
export const BANDS = [
    { points: 4, half: 3 },
    { points: 3, half: 9 },
    { points: 2, half: 15 },
] as const;

export const MIN_TEAM_SIZE = 2;
export const MAX_CLUE_LENGTH = 40;

export const otherTeam = (team: Team): Team => (team === 0 ? 1 : 0);

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    /** A team wins on reaching this. */
    winningScore: number;
    /** `solo`: times each player is the psychic. Null = depends on how many are playing. */
    roundsPerPlayer: number | null;
    /** Time to aim, or 0 for no limit. Running out hurries people; it never closes the turn. */
    guessSeconds: number;
}

export const DEFAULT_RULES: Rules = { winningScore: 10, roundsPerPlayer: null, guessSeconds: 0 };

export const rulesFrom = (settings: { choice: (id: string) => string }): Rules => {
    const rounds = settings.choice(SETTING.soloRounds);
    const timer = settings.choice(SETTING.guessTimer);
    return {
        winningScore: Number(settings.choice(SETTING.winningScore)),
        roundsPerPlayer: rounds === AUTO ? null : Number(rounds),
        guessSeconds: timer === OFF ? 0 : Number(timer),
    };
};

/** The random part of a turn, rolled by the host and handed to the reducer. */
export interface Deal {
    /** Identifies the turn: phones echo it, so an input from an older turn is never believed. */
    nonce: string;
    options: [Spectrum, Spectrum];
    target: number;
}

/** What only the psychic's phone receives. */
export interface PsychicSecret {
    nonce: string;
    options: [Spectrum, Spectrum];
    target: number;
}

export interface TurnResult {
    /** Where each guesser's needle was. In `teams`, only the guessing team's. */
    dials: Record<number, number>;
    /** The needle that counts in `teams`. */
    teamDial: number | null;
    bet: Side | null;
    /** Points won this turn, per seat (`solo`) or per team (`teams`). */
    gained: Record<number, number>;
    /** The guessing team hit the bullseye while still behind: it goes again. */
    comeback: boolean;
}

export interface Game {
    phase: Phase;
    mode: Mode;
    rules: Rules;
    players: LivePlayer[];
    teams: Record<number, Team>;
    /** Never resets within a session, not even on a rematch: it names the input buckets. */
    turn: number;
    /** 1-based within the current game. */
    round: number;
    deal: Deal | null;
    psychic: LivePlayer;
    activeTeam: Team;
    /** How many times each team has been the guessing one: rotates its psychic. */
    teamTurns: [number, number];
    spectrum: Spectrum | null;
    clue: string;
    /** When the time to aim runs out, in `serverNow()` time. */
    guessEndsAt: number | null;
    dials: Record<number, number>;
    result: TurnResult | null;
    /** By seat in `solo`; by team (0/1) in `teams`. */
    scores: Record<number, number>;
    /** Turns left of the current sudden-death pair, or null outside it. */
    suddenDeath: number | null;
}

export type Action =
    | { type: 'start'; mode: Mode; teams: Record<number, Team>; deal: Deal }
    | { type: 'clue'; card: 0 | 1; clue: string; now: number }
    | { type: 'closeGuess'; dials: Record<number, number> }
    | { type: 'closeBet'; side: Side | null }
    | { type: 'next'; deal: Deal }
    | { type: 'skip'; deal: Deal }
    | { type: 'restart' };

export const createGame = (players: LivePlayer[], rules: Rules = DEFAULT_RULES): Game => ({
    phase: 'setup',
    mode: 'solo',
    rules,
    players,
    teams: {},
    turn: 0,
    round: 0,
    deal: null,
    psychic: players[0],
    activeTeam: 0,
    teamTurns: [0, 0],
    spectrum: null,
    clue: '',
    guessEndsAt: null,
    dials: {},
    result: null,
    scores: {},
    suddenDeath: null,
});

/** Points for a needle at `dial`. A needle resting on a border takes the higher band. */
export const scoreGuess = (target: number, dial: number): number =>
    BANDS.find((band) => Math.abs(dial - target) <= band.half)?.points ?? 0;

export const median = (values: number[]): number | null => {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1
        ? sorted[middle]
        : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};

export const teamMembers = (game: Pick<Game, 'players' | 'teams'>, team: Team): LivePlayer[] =>
    game.players.filter((player) => game.teams[player.seat] === team);

/** Who moves a needle this turn. */
export const guessersOf = (
    game: Pick<Game, 'players' | 'teams' | 'mode' | 'psychic' | 'activeTeam'>,
): LivePlayer[] =>
    game.players.filter(
        (player) =>
            player.seat !== game.psychic.seat &&
            (game.mode === 'solo' || game.teams[player.seat] === game.activeTeam),
    );

/** On auto, small tables go round twice: otherwise it is over before anyone warms up. */
export const soloRounds = (playerCount: number, perPlayer: number | null): number =>
    playerCount * (perPlayer ?? (playerCount <= 4 ? 2 : 1));

const roundsOf = (game: Pick<Game, 'players' | 'rules'>): number =>
    soloRounds(game.players.length, game.rules.roundsPerPlayer);

/** The bet that stands: the majority side, or null while there is none or it is tied. */
export const resolveBet = (votes: Side[]): Side | null => {
    const left = votes.filter((vote) => vote === 'left').length;
    const right = votes.length - left;
    if (left === right) return null;
    return left > right ? 'left' : 'right';
};

export const canPlayTeams = (playerCount: number): boolean => playerCount >= MIN_TEAM_SIZE * 2;

export const teamsAreValid = (players: LivePlayer[], teams: Record<number, Team>): boolean =>
    ([0, 1] as const).every(
        (team) => players.filter((player) => teams[player.seat] === team).length >= MIN_TEAM_SIZE,
    );

const seatScores = (game: Game, gained: Record<number, number>): Record<number, number> => {
    const scores = { ...game.scores };
    for (const [key, points] of Object.entries(gained)) {
        scores[Number(key)] = (scores[Number(key)] ?? 0) + points;
    }
    return scores;
};

const revealSolo = (game: Game, target: number, dials: Record<number, number>): Game => {
    const guessers = guessersOf(game);
    const gained: Record<number, number> = {};
    let total = 0;
    for (const { seat } of guessers) {
        const points = dials[seat] === undefined ? 0 : scoreGuess(target, dials[seat]);
        gained[seat] = points;
        total += points;
    }
    gained[game.psychic.seat] = guessers.length > 0 ? Math.round(total / guessers.length) : 0;
    return {
        ...game,
        phase: 'reveal',
        dials,
        scores: seatScores(game, gained),
        result: { dials, teamDial: null, bet: null, gained, comeback: false },
    };
};

const revealTeams = (game: Game, target: number, bet: Side | null): Game => {
    const teamDial = median(Object.values(game.dials)) ?? 50;
    const points = scoreGuess(target, teamDial);
    const rivals = otherTeam(game.activeTeam);
    // A bullseye leaves nothing to bet on: the target is neither left nor right of the needle.
    const betWon = points !== 4 && bet !== null && (target < teamDial ? 'left' : 'right') === bet;
    const gained = { [game.activeTeam]: points, [rivals]: betWon ? 1 : 0 };
    const scores = seatScores(game, gained);
    return {
        ...game,
        phase: 'reveal',
        scores,
        result: {
            dials: game.dials,
            teamDial,
            bet,
            gained,
            comeback:
                points === 4 &&
                game.suddenDeath === null &&
                scores[game.activeTeam] < scores[rivals] &&
                scores[rivals] < game.rules.winningScore,
        },
    };
};

/** Deal a turn to `team` (`teams`) or to the next player round the table (`solo`). */
const dealTurn = (game: Game, deal: Deal, team: Team): Game => {
    const teamTurns: [number, number] = [...game.teamTurns];
    const round = game.round + 1;
    let psychic: LivePlayer;
    if (game.mode === 'teams') {
        const members = teamMembers(game, team);
        psychic = members[teamTurns[team] % members.length];
        teamTurns[team] += 1;
    } else {
        psychic = game.players[(round - 1) % game.players.length];
    }
    return {
        ...game,
        phase: 'clue',
        turn: game.turn + 1,
        round,
        deal,
        psychic,
        activeTeam: team,
        teamTurns,
        spectrum: null,
        clue: '',
        guessEndsAt: null,
        dials: {},
        result: null,
    };
};

/**
 * What follows a finished turn, or null when the game is over. In `teams`: a comeback replays the
 * same team; reaching the winning score ends it unless tied, and a tie is settled by one turn each, repeated.
 */
const afterTurn = (game: Game): { team: Team; suddenDeath: number | null } | null => {
    if (game.mode === 'solo') {
        return game.round < roundsOf(game) ? { team: 0, suddenDeath: null } : null;
    }
    const rivals = otherTeam(game.activeTeam);
    if (game.result?.comeback) return { team: game.activeTeam, suddenDeath: null };
    if (game.suddenDeath !== null && game.suddenDeath > 1) {
        return { team: rivals, suddenDeath: game.suddenDeath - 1 };
    }
    const [a, b] = [game.scores[0] ?? 0, game.scores[1] ?? 0];
    if (Math.max(a, b) < game.rules.winningScore) return { team: rivals, suddenDeath: null };
    return a === b ? { team: rivals, suddenDeath: 2 } : null;
};

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'start': {
            if (game.phase !== 'setup') return game;
            const base: Game = {
                ...createGame(game.players, game.rules),
                turn: game.turn,
                mode: action.mode,
                teams: action.mode === 'teams' ? action.teams : {},
                // Going second is a handicap; the rules pay for it with a point.
                scores: action.mode === 'teams' ? { 0: 0, 1: 1 } : {},
            };
            return dealTurn(base, action.deal, 0);
        }
        case 'clue':
            if (game.phase !== 'clue' || !game.deal) return game;
            return {
                ...game,
                phase: 'guess',
                spectrum: game.deal.options[action.card],
                clue: action.clue.trim().slice(0, MAX_CLUE_LENGTH),
                guessEndsAt:
                    game.rules.guessSeconds > 0
                        ? action.now + game.rules.guessSeconds * 1_000
                        : null,
            };
        case 'closeGuess':
            if (game.phase !== 'guess' || !game.deal) return game;
            return game.mode === 'solo'
                ? revealSolo(game, game.deal.target, action.dials)
                : { ...game, phase: 'bet', dials: action.dials };
        case 'closeBet':
            if (game.phase !== 'bet' || !game.deal) return game;
            return revealTeams(game, game.deal.target, action.side);
        case 'next': {
            if (game.phase !== 'reveal') return game;
            const next = afterTurn(game);
            if (!next) return { ...game, phase: 'final' };
            return dealTurn({ ...game, suddenDeath: next.suddenDeath }, action.deal, next.team);
        }
        case 'skip': {
            // The psychic is stuck, or whoever had to aim is gone: same team, same round, next psychic.
            if (game.phase !== 'clue' && game.phase !== 'guess') return game;
            if (game.mode === 'teams') {
                return dealTurn({ ...game, round: game.round - 1 }, action.deal, game.activeTeam);
            }
            const skipped = dealTurn(game, action.deal, 0);
            return game.round < roundsOf(game) ? skipped : { ...game, phase: 'final' };
        }
        case 'restart':
            return {
                ...createGame(game.players, game.rules),
                turn: game.turn,
                teams: game.teams,
            };
    }
};

/* ------------------------------------------------------------------ wire format */

/** Steps of a session, three per turn: what `session.bucket` turns into an input channel. */
export const stepOf = (turn: number, phase: Phase): number =>
    turn * 3 + (phase === 'guess' ? 1 : phase === 'bet' ? 2 : 0);

export interface ClueInput {
    nonce: string;
    card: 0 | 1;
    clue: string;
}
export interface GuessInput {
    nonce: string;
    dial: number;
    locked: boolean;
}
export interface BetInput {
    nonce: string;
    side: Side;
}
export type PhoneInput = ClueInput | GuessInput | BetInput;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

/** Phones are untrusted: every reader checks shape, range and that it belongs to THIS turn. */
export const readClue = (value: unknown, nonce: string): ClueInput | null =>
    isRecord(value) &&
    value.nonce === nonce &&
    (value.card === 0 || value.card === 1) &&
    typeof value.clue === 'string'
        ? { nonce, card: value.card, clue: value.clue }
        : null;

export const readGuess = (value: unknown, nonce: string): GuessInput | null =>
    isRecord(value) &&
    value.nonce === nonce &&
    typeof value.dial === 'number' &&
    value.dial >= 0 &&
    value.dial <= 100
        ? { nonce, dial: Math.round(value.dial), locked: value.locked === true }
        : null;

export const readBet = (value: unknown, nonce: string): BetInput | null =>
    isRecord(value) && value.nonce === nonce && (value.side === 'left' || value.side === 'right')
        ? { nonce, side: value.side }
        : null;

/** What everybody may see. The target joins it only at `reveal`. */
export interface SintoniaState {
    phase: Phase;
    mode: Mode;
    players: LivePlayer[];
    teams: Record<number, Team>;
    turn: number;
    round: number;
    /** Null in `teams`, which is played to a score and not to a number of rounds. */
    totalRounds: number | null;
    winningScore: number;
    /** Where phones send what this phase asks of them. */
    inputRound: number;
    /** Where the psychic's phone finds this turn's secret. */
    secretRound: number;
    guessEndsAt: number | null;
    guessSeconds: number;
    nonce: string;
    psychic: LivePlayer;
    activeTeam: Team;
    suddenDeath: boolean;
    spectrum: Spectrum | null;
    clue: string;
    /** `guess`: seats that have fixed their needle. `bet`: seats that have voted. */
    ready: number[];
    /** `teams`: the needle as the team drags it, live. Absent in `solo`, where it is secret. */
    teamDial: number | null;
    votes: Record<number, Side>;
    target: number | null;
    result: TurnResult | null;
    scores: Record<number, number>;
}

export interface Standing {
    id: number;
    name: string;
    score: number;
}

export const TEAM_NAMES = ['Equipo Azul', 'Equipo Naranja'] as const;

/** The scoreboard, highest first: players in `solo`, teams in `teams`. */
export const standings = (game: Pick<Game, 'mode' | 'players' | 'scores'>): Standing[] =>
    (game.mode === 'teams'
        ? ([0, 1] as const).map((team) => ({
              id: team as number,
              name: TEAM_NAMES[team] as string,
          }))
        : game.players.map((player) => ({ id: player.seat, name: player.name }))
    )
        .map((line) => ({ ...line, score: game.scores[line.id] ?? 0 }))
        .sort((a, b) => b.score - a.score || a.id - b.id);

/** 1-based rank where equal scores share the place: nobody loses on seat order. */
export const rankOf = (board: Standing[], id: number): number => {
    const mine = board.find((line) => line.id === id);
    return mine ? board.filter((line) => line.score > mine.score).length + 1 : 0;
};

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['setup', 'clue', 'guess', 'bet', 'reveal', 'final'];

const isPhase = (value: unknown): value is Phase => PHASES.some((phase) => phase === value);
const isTeam = (value: unknown): value is Team => value === 0 || value === 1;
const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;
const isDial = (value: unknown): value is number =>
    typeof value === 'number' && value >= 0 && value <= 100;

/** `{ [seat or team]: V }`, or null when any entry is off. */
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

const readSpectrum = (value: unknown): Spectrum | null =>
    isRecord(value) &&
    typeof value.left === 'string' &&
    value.left.length > 0 &&
    typeof value.right === 'string' &&
    value.right.length > 0
        ? { left: value.left, right: value.right }
        : null;

const readDeal = (value: unknown): Deal | null => {
    if (!isRecord(value) || !Array.isArray(value.options) || value.options.length !== 2) {
        return null;
    }
    const first = readSpectrum(value.options[0]);
    const second = readSpectrum(value.options[1]);
    return first && second && typeof value.nonce === 'string' && value.nonce && isDial(value.target)
        ? { nonce: value.nonce, options: [first, second], target: value.target }
        : null;
};

const readRules = (value: unknown): Rules | null =>
    isRecord(value) &&
    isCount(value.winningScore) &&
    value.winningScore > 0 &&
    (value.roundsPerPlayer === null ||
        (isCount(value.roundsPerPlayer) && value.roundsPerPlayer > 0)) &&
    isCount(value.guessSeconds)
        ? {
              winningScore: value.winningScore,
              roundsPerPlayer: value.roundsPerPlayer,
              guessSeconds: value.guessSeconds,
          }
        : null;

const readResult = (value: unknown): TurnResult | null => {
    if (!isRecord(value)) return null;
    const dials = readRecord(value.dials, isDial);
    const gained = readRecord(value.gained, isCount);
    const { teamDial, bet } = value;
    if (!dials || !gained) return null;
    if (teamDial !== null && !isDial(teamDial)) return null;
    if (bet !== null && bet !== 'left' && bet !== 'right') return null;
    return { dials, gained, teamDial, bet, comeback: value.comeback === true };
};

/**
 * Rebuild a game from this device's storage, or null if any of it doesn't add up: starting again
 * is a nuisance, but a screen that crashes on every reload is worse.
 */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw) || !isPhase(raw.phase)) return null;
    const { phase, mode, players, turn, round, activeTeam, teamTurns, suddenDeath } = raw;
    if (mode !== 'solo' && mode !== 'teams') return null;
    if (!Array.isArray(players) || players.length === 0 || !players.every(isLivePlayer)) {
        return null;
    }
    const psychicSeat = isRecord(raw.psychic) ? raw.psychic.seat : null;
    const psychic = players.find((player) => player.seat === psychicSeat);
    const rules = readRules(raw.rules);
    const teams = readRecord(raw.teams, isTeam);
    const scores = readRecord(raw.scores, isCount);
    const dials = readRecord(raw.dials, isDial);
    if (!psychic || !rules || !teams || !scores || !dials) return null;
    if (!isCount(turn) || !isCount(round) || !isTeam(activeTeam)) return null;
    if (!Array.isArray(teamTurns) || teamTurns.length !== 2) return null;
    const [first, second]: unknown[] = teamTurns;
    if (!isCount(first) || !isCount(second)) return null;
    if (suddenDeath !== null && suddenDeath !== 1 && suddenDeath !== 2) return null;
    if (raw.guessEndsAt !== null && typeof raw.guessEndsAt !== 'number') return null;
    if (typeof raw.clue !== 'string') return null;

    const deal = readDeal(raw.deal);
    const spectrum = readSpectrum(raw.spectrum);
    const result = readResult(raw.result);
    // What each phase can't do without.
    if (phase !== 'setup' && mode === 'teams' && !teamsAreValid(players, teams)) return null;
    if (phase === 'bet' && mode !== 'teams') return null;
    if (phase !== 'setup' && !deal) return null;
    if ((phase === 'guess' || phase === 'bet' || phase === 'reveal') && !spectrum) return null;
    if (phase === 'reveal' && !result) return null;

    return {
        phase,
        mode,
        rules,
        players,
        teams,
        turn,
        round,
        deal,
        psychic,
        activeTeam,
        teamTurns: [first, second],
        spectrum,
        clue: raw.clue,
        guessEndsAt: raw.guessEndsAt,
        dials,
        result,
        scores,
        suddenDeath,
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

/** Split the table in two random halves. */
export const randomTeams = (players: LivePlayer[]): Record<number, Team> =>
    Object.fromEntries(shuffle(players).map((player, index) => [player.seat, (index % 2) as Team]));

/**
 * The target can sit near an edge (a wedge may be cut off, as in the box) but the bullseye always
 * fits whole.
 */
export const randomTarget = (): number => 4 + Math.floor(Math.random() * 93);

/** A turn's dice, over the two cards the deck has just given. */
export const rollDeal = ([first, second]: Spectrum[]): Deal => ({
    nonce: Math.random().toString(36).slice(2, 10),
    options: [first, second],
    target: randomTarget(),
});
