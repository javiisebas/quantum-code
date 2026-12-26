/**
 * Código Secreto domain: 25 words, two teams and one hidden key.
 *
 * A turn: the active team's spymaster gives a clue (one word and a number) and the rest of the
 * team uncovers cards until they miss, pass or spend their guesses (the number plus one).
 *
 * Everything here is pure: the reducer never rolls dice, so the words and the key arrive inside
 * the actions as a `Deal`.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { OFF, SETTING, SHORT } from './manifest';

export type Team = 'red' | 'blue';
export type CardColor = Team | 'neutral' | 'assassin';
export type Phase = 'setup' | 'clue' | 'guess' | 'final';

export const TEAMS: readonly Team[] = ['red', 'blue'];
export const BOARD_SIZE = 25;
export const MIN_TEAM_SIZE = 2;
export const MAX_CLUE_LENGTH = 24;
export const MAX_CLUE_NUMBER = 9;

export const otherTeam = (team: Team): Team => (team === 'red' ? 'blue' : 'red');

/** How this table chose to play. Travels inside the game, so a reload cannot change it. */
export interface Rules {
    /** Words of the team that starts. The other one has one fewer. */
    firstTeamWords: number;
    /** Time for each half of a turn, or 0 for no clock. Running out only hurries people. */
    clockSeconds: number;
}

export const DEFAULT_RULES: Rules = { firstTeamWords: 9, clockSeconds: 0 };

export const rulesFrom = (settings: { choice: (id: string) => string }): Rules => {
    const clock = settings.choice(SETTING.clock);
    return {
        firstTeamWords: settings.choice(SETTING.length) === SHORT ? 7 : 9,
        clockSeconds: clock === OFF ? 0 : Number(clock),
    };
};

/** One match's board, rolled by the host and handed to the reducer. */
export interface Deal {
    /** Identifies the match. */
    nonce: string;
    words: string[];
    /** The secret: the colour under each word. */
    key: CardColor[];
    /** Has one word more, and starts. */
    first: Team;
}

export interface Clue {
    team: Team;
    /** Empty when the spymaster said it out loud. */
    text: string;
    number: number;
}

export interface Uncovered {
    index: number;
    color: CardColor;
    /** Who was playing. */
    team: Team;
    /** Who pressed, or null when it was tapped on the board. */
    seat: number | null;
    /** The step it happened in, which tells two uncovers of the same card apart. */
    step: number;
}

/** `gift`: they uncovered the rival's last word for them. */
export type Ending = 'complete' | 'gift' | 'assassin';

/** Everything an undo has to put back. */
export interface Position {
    phase: Exclude<Phase, 'setup'>;
    active: Team;
    clue: Clue | null;
    guessesLeft: number;
    revealed: boolean[];
    last: Uncovered | null;
    /** Every clue of the match, oldest first. */
    clues: Clue[];
    winner: Team | null;
    ending: Ending | null;
}

export type UndoKind = 'clue' | 'card' | 'pass';

export interface Game {
    rules: Rules;
    players: LivePlayer[];
    teams: Record<number, Team>;
    /** Seat of each team's spymaster. */
    spies: Record<Team, number>;
    wins: Record<Team, number>;
    /**
     * Goes up with every move and never comes back down, not even with an undo or a rematch: it
     * names the input channel and the nonce, so no phone's old press can count twice.
     */
    step: number;
    /** The step this match was dealt in: names the channel of its key. */
    dealStep: number;
    deal: Deal | null;
    /** Null while the teams are being made. */
    position: Position | null;
    previous: { kind: UndoKind; position: Position } | null;
    /** When this half of the turn runs out, in `serverNow()` time. */
    endsAt: number | null;
    /** The end is final: the whole key is out, the win is counted and nothing can be undone. */
    settled: boolean;
}

export type Action =
    | {
          type: 'start';
          teams: Record<number, Team>;
          spies: Record<Team, number>;
          deal: Deal;
          now: number;
      }
    | { type: 'clue'; text: string; number: number; now: number }
    | { type: 'uncover'; index: number; seat: number | null; now: number }
    | { type: 'pass'; now: number }
    | { type: 'undo'; now: number }
    | { type: 'swapSpy'; now: number }
    | { type: 'settle' }
    | { type: 'rematch'; deal: Deal; now: number }
    | { type: 'editTeams' };

export const createGame = (players: LivePlayer[], rules: Rules = DEFAULT_RULES): Game => ({
    rules,
    players,
    teams: {},
    spies: { red: 0, blue: 0 },
    wins: { red: 0, blue: 0 },
    step: 0,
    dealStep: 0,
    deal: null,
    position: null,
    previous: null,
    endsAt: null,
    settled: false,
});

export const phaseOf = (game: Pick<Game, 'position'>): Phase => game.position?.phase ?? 'setup';

export const teamMembers = (
    game: { players: LivePlayer[]; teams: Record<number, Team> },
    team: Team,
): LivePlayer[] => game.players.filter((player) => game.teams[player.seat] === team);

/** Whoever points and uncovers: the team without its spymaster. */
export const guessersOf = (
    game: { players: LivePlayer[]; teams: Record<number, Team>; spies: Record<Team, number> },
    team: Team,
): LivePlayer[] => teamMembers(game, team).filter((player) => player.seat !== game.spies[team]);

export const teamsAreValid = (players: LivePlayer[], teams: Record<number, Team>): boolean =>
    TEAMS.every((team) => teamMembers({ players, teams }, team).length >= MIN_TEAM_SIZE);

/** The chosen spymasters, or the first of the team wherever the choice is not in it any more. */
export const fitSpies = (
    players: LivePlayer[],
    teams: Record<number, Team>,
    spies: Record<Team, number>,
): Record<Team, number> => {
    const spyOf = (team: Team): number =>
        teams[spies[team]] === team
            ? spies[team]
            : (teamMembers({ players, teams }, team)[0]?.seat ?? 0);
    return { red: spyOf('red'), blue: spyOf('blue') };
};

const nextSpy = (game: Game, team: Team): number => {
    const members = teamMembers(game, team);
    const at = members.findIndex((player) => player.seat === game.spies[team]);
    return members[(at + 1) % members.length]?.seat ?? game.spies[team];
};

const wordsLeft = (key: CardColor[], revealed: boolean[], team: Team): number =>
    key.filter((color, index) => color === team && !revealed[index]).length;

export const remainingOf = (game: Pick<Game, 'deal' | 'position'>): Record<Team, number> => {
    const { deal, position } = game;
    if (!deal || !position) return { red: 0, blue: 0 };
    return {
        red: wordsLeft(deal.key, position.revealed, 'red'),
        blue: wordsLeft(deal.key, position.revealed, 'blue'),
    };
};

const deadline = (rules: Rules, now: number): number | null =>
    rules.clockSeconds > 0 ? now + rules.clockSeconds * 1_000 : null;

const dealMatch = (game: Game, deal: Deal, now: number): Game => ({
    ...game,
    step: game.step + 1,
    dealStep: game.step + 1,
    deal,
    position: {
        phase: 'clue',
        active: deal.first,
        clue: null,
        guessesLeft: 0,
        revealed: deal.words.map(() => false),
        last: null,
        clues: [],
        winner: null,
        ending: null,
    },
    previous: null,
    endsAt: deadline(game.rules, now),
    settled: false,
});

const handOver = (position: Position): Position => ({
    ...position,
    phase: 'clue',
    active: otherTeam(position.active),
    clue: null,
    guessesLeft: 0,
});

const uncover = (position: Position, key: CardColor[], card: Uncovered): Position => {
    const { active } = position;
    const next: Position = {
        ...position,
        revealed: position.revealed.map((was, index) => was || index === card.index),
        last: card,
    };
    const end = (winner: Team, ending: Ending): Position => ({
        ...next,
        phase: 'final',
        winner,
        ending,
    });
    if (card.color === 'assassin') return end(otherTeam(active), 'assassin');
    if (wordsLeft(key, next.revealed, active) === 0) return end(active, 'complete');
    if (wordsLeft(key, next.revealed, otherTeam(active)) === 0) {
        return end(otherTeam(active), 'gift');
    }
    const guessesLeft = position.guessesLeft - 1;
    return card.color === active && guessesLeft > 0 ? { ...next, guessesLeft } : handOver(next);
};

/** A move that can be taken back. The clock starts over only when the turn changes hands. */
const move = (game: Game, from: Position, to: Position, kind: UndoKind, now: number): Game => ({
    ...game,
    step: game.step + 1,
    position: to,
    previous: { kind, position: from },
    endsAt:
        to.phase === 'final'
            ? null
            : to.phase === from.phase
              ? game.endsAt
              : deadline(game.rules, now),
});

export const reducer = (game: Game, action: Action): Game => {
    const { position, deal } = game;
    switch (action.type) {
        case 'start': {
            if (position || !teamsAreValid(game.players, action.teams)) return game;
            const sameTeams = game.players.every(
                ({ seat }) => game.teams[seat] === action.teams[seat],
            );
            return dealMatch(
                {
                    ...game,
                    teams: action.teams,
                    spies: fitSpies(game.players, action.teams, action.spies),
                    wins: sameTeams ? game.wins : { red: 0, blue: 0 },
                },
                action.deal,
                action.now,
            );
        }
        case 'clue': {
            if (position?.phase !== 'clue') return game;
            const clue: Clue = {
                team: position.active,
                text: action.text,
                number: action.number,
            };
            return move(
                game,
                position,
                {
                    ...position,
                    phase: 'guess',
                    clue,
                    guessesLeft: clue.number + 1,
                    clues: [...position.clues, clue],
                },
                'clue',
                action.now,
            );
        }
        case 'uncover': {
            const { index, seat, now } = action;
            if (!deal || position?.phase !== 'guess' || position.revealed[index] !== false) {
                return game;
            }
            const card: Uncovered = {
                index,
                color: deal.key[index],
                team: position.active,
                seat,
                step: game.step,
            };
            return move(game, position, uncover(position, deal.key, card), 'card', now);
        }
        case 'pass':
            if (position?.phase !== 'guess') return game;
            return move(game, position, { ...handOver(position), last: null }, 'pass', action.now);
        case 'undo':
            if (!game.previous || game.settled) return game;
            return {
                ...game,
                step: game.step + 1,
                position: { ...game.previous.position, last: null },
                previous: null,
                endsAt: deadline(game.rules, action.now),
            };
        case 'swapSpy': {
            // The spymaster is gone or stuck: a team-mate takes the key over.
            if (position?.phase !== 'clue') return game;
            const { active } = position;
            return {
                ...game,
                step: game.step + 1,
                spies: { ...game.spies, [active]: nextSpy(game, active) },
                endsAt: deadline(game.rules, action.now),
            };
        }
        case 'settle': {
            if (position?.phase !== 'final' || !position.winner || game.settled) return game;
            const { winner } = position;
            return {
                ...game,
                settled: true,
                previous: null,
                wins: { ...game.wins, [winner]: game.wins[winner] + 1 },
            };
        }
        case 'rematch':
            if (!game.settled) return game;
            return dealMatch(
                { ...game, spies: { red: nextSpy(game, 'red'), blue: nextSpy(game, 'blue') } },
                action.deal,
                action.now,
            );
        case 'editTeams':
            if (!game.settled) return game;
            return {
                ...game,
                step: game.step + 1,
                position: null,
                previous: null,
                settled: false,
            };
    }
};

/* ------------------------------------------------------------------ clues */

/** Lower case and without accents, but «ñ» is still a letter of its own. */
export const plain = (word: string): string =>
    word
        .normalize('NFD')
        .replace(/[\u0300\u0301\u0308]/g, '')
        .normalize('NFC')
        .toLowerCase();

/** The forms of a word that are the same clue: as it is, and without its plural. */
const formsOf = (word: string): string[] => {
    const base = plain(word);
    return [base, base.replace(/s$/, ''), base.replace(/es$/, '')].filter(
        (form) => form.length > 1,
    );
};

/** What is wrong with a clue, in words for whoever is typing it, or null when it stands. */
export const clueProblem = (
    text: string,
    words: readonly string[],
    isCovered: (index: number) => boolean,
): string | null => {
    const clue = text.trim();
    if (!clue) return 'Escribe tu pista.';
    if (/\s/.test(clue)) return 'Solo una palabra, sin espacios.';
    if (clue.length > MAX_CLUE_LENGTH) return 'Demasiado larga.';
    if (!/^[\p{L}\p{M}\p{N}'’.-]+$/u.test(clue) || !/\p{L}/u.test(clue)) {
        return 'Tiene que ser una palabra.';
    }
    const forms = formsOf(clue);
    const clash = words.find(
        (word, index) =>
            isCovered(index) &&
            [word, ...word.split(' ').filter((part) => part.length > 3)].some((part) =>
                formsOf(part).some((form) => forms.includes(form)),
            ),
    );
    return clash ? `«${clash}» está en el tablero.` : null;
};

/* ------------------------------------------------------------------ wire format */

/** Channels a session has for its steps. By the time it goes round, the nonce tells them apart. */
const STEPS = 1_000;
export const channelOf = (step: number): number => step % STEPS;

export const nonceOf = (game: Pick<Game, 'deal' | 'step'>): string =>
    `${game.deal?.nonce ?? 'setup'}-${game.step}`;

export interface ClueInput {
    nonce: string;
    /** Empty = said out loud. */
    clue: string;
    number: number;
}
export interface GuessInput {
    nonce: string;
    act: 'point' | 'uncover' | 'pass';
    /** The card being pointed at, if any. */
    card: number | null;
}
export type PhoneInput = ClueInput | GuessInput;

/** What only the two spymasters' phones receive. */
export interface SpySecret {
    /** The match it belongs to. */
    match: string;
    key: CardColor[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isCard = (value: unknown): value is number => isCount(value) && value < BOARD_SIZE;
const isClueNumber = (value: unknown): value is number =>
    isCount(value) && value >= 1 && value <= MAX_CLUE_NUMBER;

/** Phones are untrusted: every reader checks the shape and that it belongs to THIS step. */
export const readClue = (
    value: unknown,
    nonce: string,
    words: readonly string[],
    revealed: readonly boolean[],
): ClueInput | null => {
    if (!isRecord(value) || value.nonce !== nonce) return null;
    const { clue, number } = value;
    if (typeof clue !== 'string' || !isClueNumber(number)) return null;
    const text = clue.trim();
    if (text && clueProblem(text, words, (index) => !revealed[index])) return null;
    return { nonce, clue: text, number };
};

export const readGuess = (
    value: unknown,
    nonce: string,
    revealed: readonly boolean[],
): GuessInput | null => {
    if (!isRecord(value) || value.nonce !== nonce) return null;
    const { act } = value;
    if (act === 'pass') return { nonce, act, card: null };
    if (act !== 'point' && act !== 'uncover') return null;
    const card = isCard(value.card) && !revealed[value.card] ? value.card : null;
    return act === 'uncover' && card === null ? null : { nonce, act, card };
};

/** What everybody may see. The hidden colours join it only when the match is settled. */
export interface CodenamesState {
    phase: Phase;
    players: LivePlayer[];
    teams: Record<number, Team>;
    spies: Record<Team, number>;
    wins: Record<Team, number>;
    remaining: Record<Team, number>;
    /** Where phones send what this step asks of them, and what they have to echo. */
    inputRound: number;
    nonce: string;
    /** Where the spymasters' phones find the key, and the match it has to be for. */
    secretRound: number;
    match: string;
    words: string[];
    /** The colour of each card already uncovered (all of them, once settled). */
    colors: (CardColor | null)[];
    /** The cards uncovered while playing. */
    revealed: boolean[];
    active: Team;
    clue: Clue | null;
    guessesLeft: number;
    clues: Clue[];
    last: Uncovered | null;
    /** Card each guesser is pointing at, by seat. */
    points: Record<number, number>;
    endsAt: number | null;
    clockSeconds: number;
    winner: Team | null;
    ending: Ending | null;
    settled: boolean;
}

export const publicState = (
    game: Game,
    points: Record<number, number>,
    bucket: (n: number) => number,
): CodenamesState => {
    const { deal, position, settled } = game;
    const revealed = position?.revealed ?? [];
    return {
        phase: phaseOf(game),
        players: game.players,
        teams: game.teams,
        spies: game.spies,
        wins: game.wins,
        remaining: remainingOf(game),
        inputRound: bucket(channelOf(game.step)),
        nonce: nonceOf(game),
        secretRound: bucket(channelOf(game.dealStep)),
        match: deal?.nonce ?? '',
        words: position && deal ? deal.words : [],
        colors:
            position && deal
                ? deal.key.map((color, index) => (settled || revealed[index] ? color : null))
                : [],
        revealed,
        active: position?.active ?? 'red',
        clue: position?.clue ?? null,
        guessesLeft: position?.guessesLeft ?? 0,
        clues: position?.clues ?? [],
        last: position?.last ?? null,
        points,
        endsAt: game.endsAt,
        clockSeconds: game.rules.clockSeconds,
        winner: position?.winner ?? null,
        ending: position?.ending ?? null,
        settled,
    };
};

/* ------------------------------------------------------------------ after a reload */

const COLORS: readonly CardColor[] = ['red', 'blue', 'neutral', 'assassin'];
const isTeam = (value: unknown): value is Team => value === 'red' || value === 'blue';
const isColor = (value: unknown): value is CardColor => COLORS.some((color) => color === value);
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
const isWord = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

const readBoard = <V>(value: unknown, accepts: (entry: unknown) => entry is V): V[] | null =>
    Array.isArray(value) && value.length === BOARD_SIZE && value.every(accepts) ? value : null;

const readPair = (value: unknown): Record<Team, number> | null =>
    isRecord(value) && isCount(value.red) && isCount(value.blue)
        ? { red: value.red, blue: value.blue }
        : null;

const readTeams = (value: unknown): Record<number, Team> | null => {
    if (!isRecord(value)) return null;
    const teams: Record<number, Team> = {};
    for (const [seat, team] of Object.entries(value)) {
        if (!isCount(Number(seat)) || !isTeam(team)) return null;
        teams[Number(seat)] = team;
    }
    return teams;
};

const readRules = (value: unknown): Rules | null =>
    isRecord(value) &&
    isCount(value.firstTeamWords) &&
    value.firstTeamWords > 1 &&
    isCount(value.clockSeconds)
        ? { firstTeamWords: value.firstTeamWords, clockSeconds: value.clockSeconds }
        : null;

const readDeal = (value: unknown): Deal | null => {
    if (!isRecord(value) || !isWord(value.nonce) || !isTeam(value.first)) return null;
    const words = readBoard(value.words, isWord);
    const key = readBoard(value.key, isColor);
    return words && key ? { nonce: value.nonce, words, key, first: value.first } : null;
};

const readStoredClue = (value: unknown): Clue | null =>
    isRecord(value) &&
    isTeam(value.team) &&
    typeof value.text === 'string' &&
    isClueNumber(value.number)
        ? { team: value.team, text: value.text, number: value.number }
        : null;

const readLast = (value: unknown): Uncovered | null => {
    if (!isRecord(value)) return null;
    const { index, color, team, seat, step } = value;
    return isCard(index) &&
        isColor(color) &&
        isTeam(team) &&
        (seat === null || isCount(seat)) &&
        isCount(step)
        ? { index, color, team, seat, step }
        : null;
};

const readPosition = (value: unknown): Position | null => {
    if (!isRecord(value) || !Array.isArray(value.clues)) return null;
    const { phase, active, guessesLeft, winner, ending } = value;
    if (phase !== 'clue' && phase !== 'guess' && phase !== 'final') return null;
    const revealed = readBoard(value.revealed, isBoolean);
    if (!revealed || !isTeam(active) || !isCount(guessesLeft)) return null;
    const clue = readStoredClue(value.clue);
    const clues = value.clues.flatMap((entry: unknown) => readStoredClue(entry) ?? []);
    const base = { active, guessesLeft, revealed, clue, clues, last: readLast(value.last) };
    if (phase === 'final') {
        if (!isTeam(winner)) return null;
        if (ending !== 'complete' && ending !== 'gift' && ending !== 'assassin') return null;
        return { ...base, phase, winner, ending };
    }
    if (phase === 'guess' && (!clue || guessesLeft === 0)) return null;
    return { ...base, phase, winner: null, ending: null };
};

const readPrevious = (value: unknown): Game['previous'] => {
    if (!isRecord(value)) return null;
    const { kind } = value;
    const position = readPosition(value.position);
    return position && (kind === 'clue' || kind === 'card' || kind === 'pass')
        ? { kind, position }
        : null;
};

/** Rebuild a game from this device's storage, or null if any of it doesn't add up. */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw)) return null;
    const { players, step, dealStep, endsAt } = raw;
    if (!Array.isArray(players) || players.length === 0 || !players.every(isLivePlayer)) {
        return null;
    }
    const rules = readRules(raw.rules);
    const teams = readTeams(raw.teams);
    const spies = readPair(raw.spies);
    const wins = readPair(raw.wins);
    if (!rules || !teams || !spies || !wins || !isCount(step) || !isCount(dealStep)) return null;
    if (endsAt !== null && typeof endsAt !== 'number') return null;

    const deal = readDeal(raw.deal);
    const position = readPosition(raw.position);
    // A position that is there but can't be read is a broken game, not one that is being set up.
    if (raw.position !== null) {
        if (!position || !deal || !teamsAreValid(players, teams)) return null;
        if (!TEAMS.every((team) => teams[spies[team]] === team)) return null;
    }
    return {
        rules,
        players,
        teams,
        spies,
        wins,
        step,
        dealStep,
        deal,
        position,
        previous: position ? readPrevious(raw.previous) : null,
        endsAt,
        settled: raw.settled === true && position?.phase === 'final',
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
    Object.fromEntries(
        shuffle(players).map((player, index): [number, Team] => [
            player.seat,
            index % 2 === 0 ? 'red' : 'blue',
        ]),
    );

export const randomSpies = (
    players: LivePlayer[],
    teams: Record<number, Team>,
): Record<Team, number> => fitSpies(shuffle(players), teams, { red: 0, blue: 0 });

export const randomTeam = (): Team => (Math.random() < 0.5 ? 'red' : 'blue');

/** A match's dice, over the words the deck has just given. */
export const rollDeal = (words: string[], first: Team, rules: Rules): Deal => {
    const mine = rules.firstTeamWords;
    const key = Array.from({ length: BOARD_SIZE }, (_, index): CardColor => {
        if (index === 0) return 'assassin';
        if (index <= mine) return first;
        return index <= mine * 2 - 1 ? otherTeam(first) : 'neutral';
    });
    return { nonce: Math.random().toString(36).slice(2, 10), words, key: shuffle(key), first };
};
