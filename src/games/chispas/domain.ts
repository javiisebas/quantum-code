/**
 * Chispas domain: one prompt, everybody writes, everybody votes for the funniest.
 *
 * Everything here is pure. The reducer never rolls dice nor reads the clock: randomness arrives in
 * a `Deal` and in answers already shuffled, and the time as `now`, so every rule can be tested
 * without a component.
 *
 * Answers are known by an id the host gives them once they are all in. Who wrote what stays on the
 * host until the reveal; each phone hears privately which one is its own.
 */

import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { OFF, PLAYER_SLOT, SETTING } from './manifest';

export type Phase = 'write' | 'vote' | 'reveal' | 'final';

export const MAX_ANSWER_LENGTH = 90;
export const POINTS_PER_VOTE = 100;
export const SPARK_BONUS = 200;
/** With three at the table, two agreeing is just an ordinary round. */
const MIN_SPARK_VOTES = 3;
/** Up to this many players a second vote would reach almost every answer. */
const MAX_SINGLE_VOTE_PLAYERS = 5;
export const VOTE_SECONDS = 45;
/** Lets every phone hear that the reveal is on before it starts. */
const REVEAL_LEAD_MS = 700;

export interface Rules {
    rounds: number;
    /** Time to write, or 0 for no limit. With a limit, voting has one too. */
    writeSeconds: number;
}

export const rulesFrom = (settings: { choice: (id: string) => string }): Rules => {
    const clock = settings.choice(SETTING.clock);
    return {
        rounds: Number(settings.choice(SETTING.rounds)),
        writeSeconds: clock === OFF ? 0 : Number(clock),
    };
};

/** The random part of a round, rolled by the host and handed to the reducer. */
export interface Deal {
    nonce: string;
    /** A prompt from the deck, maybe with a gap for a player's name. */
    template: string;
    /** 0 to 1: which player fills the gap. */
    pick: number;
}

/** Different people may have written the same thing: it is one answer with several authors. */
export interface Answer {
    id: number;
    text: string;
    seats: number[];
}

/** Voter's seat to the answers chosen, favourite first. */
export type Ballots = Record<number, number[]>;

export interface RevealedAnswer extends Answer {
    votes: { seat: number; points: number }[];
    /** Everybody else chose it. */
    spark: boolean;
    points: number;
    /** What each of its authors takes home. */
    gained: number;
}

export interface BestAnswer {
    prompt: string;
    text: string;
    seats: number[];
    /** Its points before the last round's double, so that every round competes alike. */
    worth: number;
}

export interface Game {
    phase: Phase;
    rules: Rules;
    players: LivePlayer[];
    /** Never resets within a session, not even on a rematch: it names the input channels. */
    turn: number;
    /** 1-based within the current game. */
    round: number;
    nonce: string;
    prompt: string;
    /** Who this round's prompt is about, if anybody. */
    target: number | null;
    /** The last player a prompt was about, so the next one is about somebody else. */
    lastTarget: number | null;
    /** When this phase runs out, in `serverNow()` time. */
    endsAt: number | null;
    answers: Answer[];
    /** Least voted first: the order they are shown in. */
    result: RevealedAnswer[];
    /** When the reveal starts, in `serverNow()` time. Null = all of it is already shown. */
    revealAt: number | null;
    scores: Record<number, number>;
    /** Players who sat out a whole round. Nobody waits for them until they show up again. */
    away: number[];
    best: BestAnswer | null;
}

export type Action =
    | { type: 'closeWrite'; answers: Answer[]; now: number }
    | { type: 'closeVote'; ballots: Ballots; now: number }
    | { type: 'showAll' }
    | { type: 'next'; deal: Deal; now: number }
    | { type: 'end' }
    | { type: 'swap'; deal: Deal; now: number }
    | { type: 'restart'; deal: Deal; now: number };

/* ------------------------------------------------------------------ rules */

export const votesEach = (playerCount: number): 1 | 2 =>
    playerCount > MAX_SINGLE_VOTE_PLAYERS ? 2 : 1;

/** How many answers a voter has to choose: never more than there are to choose from. */
export const picksNeeded = (
    playerCount: number,
    answers: readonly { id: number }[],
    own: number | null,
): number => Math.min(votesEach(playerCount), answers.filter((answer) => answer.id !== own).length);

export const ownAnswer = (answers: Answer[], seat: number): number | null =>
    answers.find((answer) => answer.seats.includes(seat))?.id ?? null;

export const isLastRound = (game: { round: number; rules: Rules }): boolean =>
    game.round >= game.rules.rounds;

/** Tidy what a phone sent. Empty when there is nothing in it that can be seen. */
export const cleanAnswer = (text: string): string => {
    const tidy = text.replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH).trim();
    return /[\p{L}\p{N}\p{P}\p{S}]/u.test(tidy) ? tidy : '';
};

/** «¡El Jamón!» and «el jamon» are the same joke; «año» and «ano» are not. */
const sameness = (text: string): string => {
    const plain = text
        .toLowerCase()
        .normalize('NFD')
        .replace(/(?!\u0303)\p{M}/gu, '')
        .normalize('NFC')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    return plain || text;
};

export const shuffle = <T>(items: readonly T[], random: () => number = Math.random): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

/** One answer per different text, in an order that says nothing about who wrote it. */
export const buildAnswers = (
    players: LivePlayer[],
    texts: Record<number, string>,
    random?: () => number,
): Answer[] => {
    const byText = new Map<string, { text: string; seats: number[] }>();
    for (const { seat } of players) {
        const text = cleanAnswer(texts[seat] ?? '');
        if (!text) continue;
        const same = byText.get(sameness(text));
        if (same) same.seats.push(seat);
        else byText.set(sameness(text), { text, seats: [seat] });
    }
    return shuffle([...byText.values()], random).map((answer, id) => ({ id, ...answer }));
};

/** Shared among the authors, rounded up to a tidy number. */
const split = (points: number, authors: number): number => Math.ceil(points / authors / 10) * 10;

/** Count the votes. The result goes from least to most voted. */
export const scoreRound = (
    players: LivePlayer[],
    answers: Answer[],
    ballots: Ballots,
    multiplier: number,
): RevealedAnswer[] => {
    // Nothing to choose between, so nobody voted: showing up is worth one vote.
    if (answers.length === 1) {
        const points = POINTS_PER_VOTE * multiplier * answers[0].seats.length;
        return [
            {
                ...answers[0],
                votes: [],
                spark: false,
                points,
                gained: POINTS_PER_VOTE * multiplier,
            },
        ];
    }
    const top = votesEach(players.length);
    return answers
        .map((answer) => {
            const others = players.filter(({ seat }) => !answer.seats.includes(seat));
            const voters = others.filter(({ seat }) => (ballots[seat] ?? []).length > 0);
            const votes = voters.flatMap(({ seat }) => {
                const position = ballots[seat].indexOf(answer.id);
                return position === -1 || position >= top
                    ? []
                    : [{ seat, points: (top - position) * POINTS_PER_VOTE * multiplier }];
            });
            const spark =
                voters.length >= MIN_SPARK_VOTES &&
                voters.length * 2 > others.length &&
                voters.every(({ seat }) => ballots[seat][0] === answer.id);
            const points =
                votes.reduce((sum, vote) => sum + vote.points, 0) +
                (spark ? SPARK_BONUS * multiplier : 0);
            return { ...answer, votes, spark, points, gained: split(points, answer.seats.length) };
        })
        .sort((a, b) => a.points - b.points || a.id - b.id);
};

/** The answer or answers that won the round, or none when nobody got a vote. */
export const roundWinners = (result: RevealedAnswer[]): RevealedAnswer[] => {
    const top = Math.max(0, ...result.map((answer) => answer.points));
    return top === 0 ? [] : result.filter((answer) => answer.points === top);
};

/* ------------------------------------------------------------------ the phases */

const deadline = (now: number, seconds: number): number | null =>
    seconds > 0 ? now + seconds * 1_000 : null;

const dealRound = (game: Game, deal: Deal, now: number, round: number): Game => {
    let prompt = deal.template;
    let target: number | null = null;
    if (prompt.includes(PLAYER_SLOT)) {
        const rested = game.players.filter(({ seat }) => seat !== game.lastTarget);
        const player = rested[Math.min(rested.length - 1, Math.floor(deal.pick * rested.length))];
        prompt = prompt.split(PLAYER_SLOT).join(player.name);
        target = player.seat;
    }
    return {
        ...game,
        phase: 'write',
        turn: game.turn + 1,
        round,
        nonce: deal.nonce,
        prompt,
        target,
        lastTarget: target ?? game.lastTarget,
        endsAt: deadline(now, game.rules.writeSeconds),
        answers: [],
        result: [],
        revealAt: null,
    };
};

export const createGame = (players: LivePlayer[], rules: Rules, deal: Deal, now: number): Game =>
    dealRound(
        {
            phase: 'write',
            rules,
            players,
            turn: 0,
            round: 0,
            nonce: '',
            prompt: '',
            target: null,
            lastTarget: null,
            endsAt: null,
            answers: [],
            result: [],
            revealAt: null,
            scores: {},
            away: [],
            best: null,
        },
        deal,
        now,
        1,
    );

const reveal = (game: Game, answers: Answer[], ballots: Ballots, now: number): Game => {
    const multiplier = isLastRound(game) ? 2 : 1;
    const result = scoreRound(game.players, answers, ballots, multiplier);
    const scores = { ...game.scores };
    for (const { seats, gained } of result) {
        for (const seat of seats) scores[seat] = (scores[seat] ?? 0) + gained;
    }
    const top = answers.length > 1 ? roundWinners(result)[0] : undefined;
    const worth = (top?.points ?? 0) / multiplier;
    return {
        ...game,
        phase: 'reveal',
        answers,
        result,
        scores,
        endsAt: null,
        revealAt: now + REVEAL_LEAD_MS,
        best:
            top && worth > (game.best?.worth ?? 0)
                ? { prompt: game.prompt, text: top.text, seats: top.seats, worth }
                : game.best,
    };
};

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'closeWrite':
            if (game.phase !== 'write') return game;
            if (action.answers.length < 2) {
                // No vote to notice who is back, so whoever has written is.
                const away = game.away.filter((seat) => ownAnswer(action.answers, seat) === null);
                return { ...reveal(game, action.answers, {}, action.now), away };
            }
            return {
                ...game,
                phase: 'vote',
                answers: action.answers,
                endsAt: deadline(action.now, game.rules.writeSeconds > 0 ? VOTE_SECONDS : 0),
            };
        case 'closeVote': {
            if (game.phase !== 'vote') return game;
            const away = game.players
                .map(({ seat }) => seat)
                .filter(
                    (seat) =>
                        ownAnswer(game.answers, seat) === null &&
                        (action.ballots[seat] ?? []).length === 0,
                );
            return { ...reveal(game, game.answers, action.ballots, action.now), away };
        }
        case 'showAll':
            return game.phase === 'reveal' ? { ...game, revealAt: null } : game;
        case 'next':
            return game.phase === 'reveal' && !isLastRound(game)
                ? dealRound(game, action.deal, action.now, game.round + 1)
                : game;
        case 'end':
            return game.phase === 'reveal' && isLastRound(game)
                ? { ...game, phase: 'final' }
                : game;
        case 'swap':
            return game.phase === 'write'
                ? dealRound(game, action.deal, action.now, game.round)
                : game;
        case 'restart':
            return game.phase === 'final'
                ? dealRound(
                      { ...game, scores: {}, away: [], best: null },
                      action.deal,
                      action.now,
                      1,
                  )
                : game;
    }
};

/* ------------------------------------------------------------------ the staged reveal */

/** A moment of the reveal: which answers are on stage and whether their authors are named yet. */
export interface Beat {
    /** Milliseconds from the start of the reveal. */
    at: number;
    ids: number[];
    authors: boolean;
    /** The best of the round, which stays on screen. */
    winners: boolean;
}

const ZEROS_MS = 2_800;
const AUTHOR_MS = 1_500;

/** Those without votes together, then one at a time and faster the more there are, then the best. */
export const revealBeats = (result: RevealedAnswer[]): Beat[] => {
    const winners = roundWinners(result);
    const zeros = result.filter((answer) => answer.points === 0);
    const middle = result.filter((answer) => answer.points > 0 && !winners.includes(answer));
    const beats: Beat[] = [];
    let at = 0;
    if (zeros.length > 0) {
        beats.push({ at, ids: zeros.map(({ id }) => id), authors: true, winners: false });
        at += ZEROS_MS;
    }
    const each = Math.max(1_700, Math.min(3_000, 10_000 / Math.max(1, middle.length)));
    for (const { id } of middle) {
        beats.push({ at, ids: [id], authors: false, winners: false });
        beats.push({ at: at + each / 2, ids: [id], authors: true, winners: false });
        at += each;
    }
    if (winners.length > 0) {
        const ids = winners.map(({ id }) => id);
        beats.push({ at, ids, authors: false, winners: true });
        beats.push({ at: at + AUTHOR_MS, ids, authors: true, winners: true });
    }
    return beats;
};

/** When everything has been told: a breath after the last beat. */
export const revealLength = (beats: Beat[]): number => (beats.at(-1)?.at ?? 0) + 1_500;

/* ------------------------------------------------------------------ wire format */

/** Steps of a session, three per round. The lap is harmless: every input carries its nonce. */
export const stepOf = (turn: number, phase: Phase): number =>
    (turn % 333) * 3 + (phase === 'write' ? 0 : phase === 'vote' ? 1 : 2);

/** What phones echo, so an input is only ever read in the phase it was meant for. */
export const phaseNonce = (game: Pick<Game, 'nonce' | 'phase'>): string =>
    `${game.nonce}-${game.phase}`;

export interface WriteInput {
    nonce: string;
    text: string;
    /** False while it is still a draft, which counts only if time runs out. */
    done: boolean;
}
export interface VoteInput {
    nonce: string;
    picks: number[];
}
export interface CheerInput {
    nonce: string;
    /** Index in `CHEERS`. */
    emoji: number;
    /** How many this phone has sent in this reveal: the board shows the difference. */
    count: number;
}
export type PhoneInput = WriteInput | VoteInput | CheerInput;

/** What only one phone hears while voting: which answer is its own. */
export interface OwnSecret {
    nonce: string;
    own: number | null;
}

export const CHEERS = ['😂', '🔥', '👏', '😱', '🤦'] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;
const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0;

export const readWrite = (value: unknown, nonce: string): WriteInput | null => {
    if (!isRecord(value) || value.nonce !== nonce || typeof value.text !== 'string') return null;
    const text = cleanAnswer(value.text);
    return { nonce, text, done: value.done === true && text !== '' };
};

/** Only answers on the ballot, once each, never the voter's own. */
export const readVote = (
    value: unknown,
    nonce: string,
    answers: readonly { id: number }[],
    own: number | null,
    playerCount: number,
): VoteInput | null => {
    if (!isRecord(value) || value.nonce !== nonce || !Array.isArray(value.picks)) return null;
    const sent: unknown[] = value.picks;
    const picks = answers
        .map(({ id }) => id)
        .filter((id) => id !== own && sent.includes(id))
        .sort((a, b) => sent.indexOf(a) - sent.indexOf(b))
        .slice(0, votesEach(playerCount));
    return { nonce, picks };
};

export const readCheer = (value: unknown, nonce: string): CheerInput | null =>
    isRecord(value) &&
    value.nonce === nonce &&
    isCount(value.emoji) &&
    value.emoji < CHEERS.length &&
    isCount(value.count)
        ? { nonce, emoji: value.emoji, count: value.count }
        : null;

/** What everybody may see. Authors join it only at `reveal`. */
export interface ChispasState {
    phase: Phase;
    players: LivePlayer[];
    round: number;
    totalRounds: number;
    nonce: string;
    /** Where phones send what this phase asks of them, and read what is only theirs. */
    inputRound: number;
    prompt: string;
    target: number | null;
    endsAt: number | null;
    /** How long this phase lasts, or 0 with no limit. */
    seconds: number;
    /** Seats that are done with this phase. */
    ready: number[];
    /** `write`: seats with a draft under way. */
    writing: number[];
    away: number[];
    /** `vote`: what to choose from. */
    options: { id: number; text: string }[];
    result: RevealedAnswer[];
    revealAt: number | null;
    scores: Record<number, number>;
    best: BestAnswer | null;
}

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

/** 1-based rank where equal scores share the place. */
export const rankOf = (board: Standing[], seat: number): number => {
    const mine = board.find((line) => line.seat === seat);
    return mine ? board.filter((line) => line.score > mine.score).length + 1 : 0;
};

/** Everyone sharing first place, or nobody while there are no points to win with. */
export const leaders = (board: Standing[]): Standing[] =>
    board.filter((line) => line.score > 0 && line.score === board[0].score);

/* ------------------------------------------------------------------ after a reload */

const PHASES: readonly Phase[] = ['write', 'vote', 'reveal', 'final'];

const isTime = (value: unknown): value is number | null =>
    value === null || (typeof value === 'number' && Number.isFinite(value));

const readList = <V>(value: unknown, read: (entry: unknown) => V | null): V[] | null => {
    if (!Array.isArray(value)) return null;
    const out: V[] = [];
    for (const entry of value) {
        const item = read(entry);
        if (item === null) return null;
        out.push(item);
    }
    return out;
};

/**
 * Rebuild a game from this device's storage, or null if any of it doesn't add up: starting again
 * is a nuisance, but a screen that crashes on every reload is worse.
 */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw)) return null;
    const phase = PHASES.find((known) => known === raw.phase);
    const { turn, round, nonce, prompt, target, lastTarget, endsAt, revealAt, rules, best } = raw;
    const players = readList(raw.players, (entry) => (isLivePlayer(entry) ? entry : null));
    if (!phase || !players || players.length < 2) return null;

    const isSeat = (value: unknown): value is number =>
        players.some((player) => player.seat === value);
    const isSeatOrNobody = (value: unknown): value is number | null =>
        value === null || isSeat(value);
    const readSeats = (value: unknown): number[] | null =>
        readList(value, (seat) => (isSeat(seat) ? seat : null));
    const readAnswer = (value: unknown): Answer | null => {
        if (!isRecord(value) || !isCount(value.id) || typeof value.text !== 'string') return null;
        const seats = readSeats(value.seats);
        return seats && seats.length > 0 ? { id: value.id, text: value.text, seats } : null;
    };
    const readRevealed = (value: unknown): RevealedAnswer | null => {
        const answer = readAnswer(value);
        if (!answer || !isRecord(value)) return null;
        const votes = readList(value.votes, (vote) =>
            isRecord(vote) && isSeat(vote.seat) && isCount(vote.points)
                ? { seat: vote.seat, points: vote.points }
                : null,
        );
        return votes && isCount(value.points) && isCount(value.gained)
            ? {
                  ...answer,
                  votes,
                  spark: value.spark === true,
                  points: value.points,
                  gained: value.gained,
              }
            : null;
    };
    const readBest = (value: unknown): BestAnswer | null => {
        if (!isRecord(value) || typeof value.prompt !== 'string') return null;
        const seats = readSeats(value.seats);
        return seats && typeof value.text === 'string' && isCount(value.worth)
            ? { prompt: value.prompt, text: value.text, seats, worth: value.worth }
            : null;
    };

    const answers = readList(raw.answers, readAnswer);
    const result = readList(raw.result, readRevealed);
    const away = readSeats(raw.away);
    if (!answers || !result || !away || !isRecord(raw.scores)) return null;
    if (!isRecord(rules) || !isCount(rules.rounds) || !isCount(rules.writeSeconds)) return null;
    if (!isCount(turn) || !isCount(round) || round < 1 || rules.rounds < 1) return null;
    if (typeof nonce !== 'string' || !nonce || typeof prompt !== 'string' || !prompt) return null;
    if (!isSeatOrNobody(target) || !isSeatOrNobody(lastTarget)) return null;
    if (!isTime(endsAt) || !isTime(revealAt)) return null;
    if (phase === 'vote' && answers.length < 2) return null;
    if (phase === 'reveal' && result.length !== answers.length) return null;

    const scores: Record<number, number> = {};
    for (const [seat, score] of Object.entries(raw.scores)) {
        if (!isSeat(Number(seat)) || !isCount(score)) return null;
        scores[Number(seat)] = score;
    }

    return {
        phase,
        rules: { rounds: rules.rounds, writeSeconds: rules.writeSeconds },
        players,
        turn,
        round,
        nonce,
        prompt,
        target,
        lastTarget,
        endsAt,
        answers,
        result,
        revealAt,
        scores,
        away,
        best: readBest(best),
    };
};

/* ------------------------------------------------------------------ dice */

export const rollDeal = ([template]: string[]): Deal => ({
    nonce: Math.random().toString(36).slice(2, 10),
    template,
    pick: Math.random(),
});
