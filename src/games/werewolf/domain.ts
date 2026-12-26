import { isLivePlayer, type LivePlayer } from '../_shared/live/live-session';
import { tally } from '../_shared/live/tally';
import { AUTO, OFF, SETTING } from './manifest';
import { isRole, type Role, ROLE_IDS, ROLES } from './roles';

/**
 * Hombres Lobo's rules, with no screen and no network.
 *
 * A round is night → dawn → morning → debate → vote → verdict. The night takes two steps because
 * the witch has to know who was attacked: in `night` wolves, seer and Cupid choose; in `dawn` the
 * witch decides and the seer reads what they found. In both, every phone has something to answer.
 */
export type Phase =
    | 'cards'
    | 'night'
    | 'dawn'
    | 'morning'
    | 'debate'
    | 'vote'
    | 'verdict'
    | 'hunter'
    | 'shot'
    | 'final';

const PHASES: readonly Phase[] = [
    'cards',
    'night',
    'dawn',
    'morning',
    'debate',
    'vote',
    'verdict',
    'hunter',
    'shot',
    'final',
];

/* ------------------------------------------------------------------ rules */

export type Special = 'vidente' | 'bruja' | 'cazador' | 'cupido';
/** Every special role, in the order they join as the table grows, and the table each one needs. */
export const SPECIAL_FROM: readonly { role: Special; players: number }[] = [
    { role: 'vidente', players: 5 },
    { role: 'bruja', players: 6 },
    { role: 'cazador', players: 7 },
    { role: 'cupido', players: 8 },
];

export interface Rules {
    /** Null = depends on how many are playing. */
    wolves: number | null;
    specials: Record<Special, boolean>;
    /** 0 for no limit. */
    debateSeconds: number;
    /** Nobody is attacked on the first night. */
    calmStart: boolean;
    runoff: boolean;
    /** Show the card of whoever leaves the game. */
    reveal: boolean;
}

/** Up to this many players, one death before anybody has played decides half the game. */
const CALM_UP_TO = 7;

export const rulesFrom = (
    settings: { choice: (id: string) => string; flag: (id: string) => boolean },
    playerCount: number,
): Rules => {
    const wolves = settings.choice(SETTING.wolves);
    const debate = settings.choice(SETTING.debate);
    const firstNight = settings.choice(SETTING.firstNight);
    return {
        wolves: wolves === AUTO ? null : Number(wolves),
        specials: {
            vidente: settings.flag(SETTING.seer),
            bruja: settings.flag(SETTING.witch),
            cazador: settings.flag(SETTING.hunter),
            cupido: settings.flag(SETTING.cupid),
        },
        debateSeconds: debate === OFF ? 0 : Number(debate),
        calmStart: firstNight === AUTO ? playerCount <= CALM_UP_TO : firstNight === 'calm',
        runoff: settings.choice(SETTING.tie) === 'runoff',
        reveal: settings.flag(SETTING.reveal),
    };
};

export const wolfCount = (playerCount: number, wanted: number | null): number => {
    const auto = playerCount >= 17 ? 4 : playerCount >= 12 ? 3 : playerCount >= 7 ? 2 : 1;
    const most = Math.max(1, Math.floor((playerCount - 1) / 3));
    return Math.min(most, Math.max(1, wanted ?? auto));
};

/** The cards for a table, unshuffled, wolves first. */
export const compose = (playerCount: number, rules: Pick<Rules, 'wolves' | 'specials'>): Role[] => {
    const cards = new Array<Role>(wolfCount(playerCount, rules.wolves)).fill('lobo');
    for (const { role, players } of SPECIAL_FROM) {
        if (rules.specials[role] && playerCount >= players) cards.push(role);
    }
    while (cards.length < playerCount) cards.push('aldeano');
    return cards;
};

/* ------------------------------------------------------------------ state */

export type Cause = 'wolves' | 'poison' | 'love' | 'vote' | 'hunter' | 'left';
export interface Death {
    seat: number;
    cause: Cause;
}

export type Couple = [number, number];

/** What happened in one night and the day after it. The final screen tells the game from these. */
export interface Chapter {
    couple: Couple | null;
    attack: number | null;
    look: number | null;
    saved: boolean;
    poison: number | null;
    /** In the order they fell, night first. */
    deaths: Death[];
    /** There was a vote and nobody left. */
    spared: boolean;
}

/** The random part of a game, rolled by the host and handed to the engine. */
export interface Deal {
    /** Picks the narrator's lines and, with the step, names each phase. */
    seed: number;
    roles: Record<number, Role>;
}

export interface Game {
    phase: Phase;
    /** Grows with every phase and never resets, not even on a rematch: it names the channels. */
    step: number;
    /** The step this game started at. */
    firstStep: number;
    seed: number;
    rules: Rules;
    players: LivePlayer[];
    roles: Record<number, Role>;
    alive: number[];
    lovers: Couple | null;
    /** The hunter has fallen and has a shot left. */
    hunter: number | null;
    /** Second round of a vote: only these can be voted. */
    candidates: number[] | null;
    /** The last vote (`BLANK` for nobody), or null if this day has not had one. */
    ballot: Record<number, number> | null;
    /** Who has fallen in the news that are on screen. */
    fallen: Death[];
    question: string;
    /** Who the village pointed at when asked. */
    pointed: number[];
    /** What most of them chose before dawn. */
    leaning: 'a' | 'b' | null;
    /** In `serverNow()` time. */
    endsAt: number | null;
    /** One per night. */
    log: Chapter[];
}

/** «Nobody», in a vote or with the hunter's shot. Seats start at 1. */
export const BLANK = 0;

export type DawnMove =
    { kind: 'a' } | { kind: 'b' } | { kind: 'save' } | { kind: 'poison'; target: number };

/** What the phones have said in this phase, already checked against the rules. */
export interface Answers {
    /** `night`: who each one points at, also while still deciding. */
    picks: Record<number, number[]>;
    dawn: Record<number, DawnMove>;
    /** `vote` and `hunter`. */
    votes: Record<number, number>;
    /** Seats with nothing left to do. */
    done: number[];
}

export const NO_ANSWERS: Answers = { picks: {}, dawn: {}, votes: {}, done: [] };

export type Action =
    /** Move on with whatever has been answered. */
    | {
          type: 'close';
          step: number;
          answers: Answers;
          /** 0–1: breaks a tie among wolves. */
          roll: number;
          question: string;
          now: number;
      }
    /** The host takes out someone who has gone home. */
    | { type: 'leave'; seat: number }
    | { type: 'restart'; deal: Deal };

/* ------------------------------------------------------------------ reading a game */

export const dayOf = (game: Pick<Game, 'log'>): number => game.log.length;
export const chapterOf = (game: Pick<Game, 'log'>): Chapter | null => game.log.at(-1) ?? null;
export const isWolf = (game: Pick<Game, 'roles'>, seat: number): boolean =>
    game.roles[seat] === 'lobo';
export const aliveWolves = (game: Pick<Game, 'roles' | 'alive'>): number[] =>
    game.alive.filter((seat) => isWolf(game, seat));
export const nonceOf = (game: Pick<Game, 'seed' | 'step'>): string => `${game.seed}-${game.step}`;

export const wolvesAttack = (game: Pick<Game, 'log' | 'rules'>): boolean =>
    dayOf(game) > 1 || !game.rules.calmStart;

export const potionsOf = (game: Pick<Game, 'log'>): { life: boolean; death: boolean } => ({
    life: !game.log.some((chapter) => chapter.saved),
    death: !game.log.some((chapter) => chapter.poison !== null),
});

export type Task = 'attack' | 'look' | 'couple' | 'question' | 'potion' | 'either';

/** What the phone in `seat` has to answer tonight. */
export const taskOf = (game: Game, seat: number): Task | null => {
    if (!game.alive.includes(seat)) return null;
    const role = game.roles[seat];
    if (game.phase === 'night') {
        if (role === 'lobo' && wolvesAttack(game)) return 'attack';
        if (role === 'vidente') return 'look';
        if (role === 'cupido' && dayOf(game) === 1) return 'couple';
        return 'question';
    }
    if (game.phase === 'dawn') {
        const { life, death } = potionsOf(game);
        const useful = death || (life && chapterOf(game)?.attack !== null);
        return role === 'bruja' && wolvesAttack(game) && useful ? 'potion' : 'either';
    }
    return null;
};

/** Who `seat` may point at tonight. */
export const targetsOf = (game: Game, seat: number): number[] => {
    switch (taskOf(game, seat)) {
        case 'attack':
            return game.alive.filter((other) => !isWolf(game, other));
        case 'look':
        case 'potion':
            return game.alive.filter((other) => other !== seat);
        case 'couple':
        case 'question':
            return game.alive;
        default:
            return [];
    }
};

export const canBeVoted = (game: Pick<Game, 'alive' | 'candidates'>): number[] =>
    game.candidates ? game.candidates.filter((seat) => game.alive.includes(seat)) : game.alive;

export type Winner = 'village' | 'wolves' | 'lovers' | 'nobody';

/** Who has won, or null while the game goes on. */
export const winnerOf = ({
    alive,
    roles,
    lovers,
}: Pick<Game, 'alive' | 'roles' | 'lovers'>): Winner | null => {
    if (alive.length === 0) return 'nobody';
    const wolves = alive.filter((seat) => roles[seat] === 'lobo').length;
    const mixed =
        lovers !== null && (roles[lovers[0]] === 'lobo') !== (roles[lovers[1]] === 'lobo');
    if (mixed && alive.length === 2 && lovers.every((seat) => alive.includes(seat))) {
        return 'lovers';
    }
    if (wolves === 0) return 'village';
    return wolves * 2 >= alive.length ? 'wolves' : null;
};

/** The seats that celebrate. Being out does not matter: the side wins together. */
export const winningSeats = (
    game: Pick<Game, 'players' | 'alive' | 'roles' | 'lovers'>,
): number[] => {
    const winner = winnerOf(game);
    if (winner === 'lovers') return game.lovers ? [...game.lovers] : [];
    if (winner !== 'village' && winner !== 'wolves') return [];
    const side = winner === 'village' ? 'pueblo' : 'lobos';
    return game.players
        .map(({ seat }) => seat)
        .filter((seat) => ROLES[game.roles[seat]].side === side);
};

/* ------------------------------------------------------------------ what a phone sends */

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isSeat = (value: unknown): value is number => isCount(value) && value > 0;

export type PhoneInput = { nonce: string } & (
    | { ready: boolean }
    | { picks: number[]; locked: boolean }
    | { move: DawnMove }
    | { vote: number }
);

const readMove = (raw: unknown): DawnMove | null => {
    if (!isRecord(raw)) return null;
    if (raw.kind === 'a' || raw.kind === 'b' || raw.kind === 'save') return { kind: raw.kind };
    return raw.kind === 'poison' && isSeat(raw.target)
        ? { kind: 'poison', target: raw.target }
        : null;
};

const moveIsLegal = (game: Game, seat: number, move: DawnMove): boolean => {
    if (move.kind === 'a') return true;
    // For the witch, `a` is «do nothing» and there is no `b`.
    if (taskOf(game, seat) !== 'potion') return move.kind === 'b';
    const { life, death } = potionsOf(game);
    if (move.kind === 'save') return life && chapterOf(game)?.attack != null;
    return move.kind === 'poison' && death && targetsOf(game, seat).includes(move.target);
};

/** Reads every phone's input for the current phase, dropping what does not follow the rules. */
export const collect = (game: Game, inputs: Record<number, unknown>): Answers => {
    const nonce = nonceOf(game);
    const answers: Answers = { picks: {}, dawn: {}, votes: {}, done: [] };
    const seats = game.phase === 'hunter' ? [game.hunter ?? BLANK] : game.alive;
    for (const seat of seats) {
        const raw = inputs[seat];
        if (!isRecord(raw) || raw.nonce !== nonce) continue;
        switch (game.phase) {
            case 'cards':
            case 'debate':
                if (raw.ready === true) answers.done.push(seat);
                break;
            case 'night': {
                if (!Array.isArray(raw.picks)) break;
                const allowed = targetsOf(game, seat);
                const picks = [...new Set(raw.picks.filter(isSeat))].filter((pick) =>
                    allowed.includes(pick),
                );
                const wanted = taskOf(game, seat) === 'couple' ? 2 : 1;
                if (picks.length !== wanted) break;
                answers.picks[seat] = picks;
                if (raw.locked === true) answers.done.push(seat);
                break;
            }
            case 'dawn': {
                const move = readMove(raw.move);
                if (!move || !moveIsLegal(game, seat, move)) break;
                answers.dawn[seat] = move;
                answers.done.push(seat);
                break;
            }
            case 'vote':
            case 'hunter': {
                const allowed = game.phase === 'vote' ? canBeVoted(game) : game.alive;
                if (!isCount(raw.vote)) break;
                if (raw.vote !== BLANK && !allowed.includes(raw.vote)) break;
                // Voting for yourself is how a table gets a cheap laugh and a wrong result.
                if (raw.vote === seat) break;
                answers.votes[seat] = raw.vote;
                answers.done.push(seat);
                break;
            }
        }
    }
    return answers;
};

const attackVotes = (game: Game, answers: Answers): Record<number, number> => {
    const votes: Record<number, number> = {};
    for (const [key, picks] of Object.entries(answers.picks)) {
        const seat = Number(key);
        if (taskOf(game, seat) === 'attack') votes[seat] = picks[0];
    }
    return votes;
};

/** Nobody is left to wait for, so the phase can close by itself. */
export const isSettled = (game: Game, answers: Answers): boolean => {
    const everyone = answers.done.length >= game.alive.length;
    switch (game.phase) {
        case 'cards':
        case 'dawn':
        case 'vote':
            return everyone;
        case 'night':
            // A split pack gets the rest of the night to agree.
            return everyone && new Set(Object.values(attackVotes(game, answers))).size <= 1;
        case 'debate':
            return answers.done.length * 2 > game.alive.length;
        case 'hunter':
            return answers.done.length > 0;
        default:
            return false;
    }
};

/* ------------------------------------------------------------------ the night, resolved */

/**
 * Who does not wake up. The pack attacks, the witch saves or poisons, and love drags the other
 * one along. The seer and Cupid have acted by then: falling tonight does not undo it.
 */
export const resolveNight = ({
    alive,
    lovers,
    attack,
    saved,
    poison,
}: {
    alive: readonly number[];
    lovers: Couple | null;
    attack: number | null;
    saved: boolean;
    poison: number | null;
}): Death[] => {
    const deaths: Death[] = [];
    if (attack !== null && !saved && alive.includes(attack)) {
        deaths.push({ seat: attack, cause: 'wolves' });
    }
    if (poison !== null && alive.includes(poison) && !deaths.some(({ seat }) => seat === poison)) {
        deaths.push({ seat: poison, cause: 'poison' });
    }
    return withGrief(deaths, alive, lovers);
};

/** Adds the lover left behind, if there is one. */
export const withGrief = (
    deaths: Death[],
    alive: readonly number[],
    lovers: Couple | null,
): Death[] => {
    if (!lovers) return deaths;
    const falls = (seat: number) => deaths.some((death) => death.seat === seat);
    const widowed = lovers.find((seat) => alive.includes(seat) && !falls(seat));
    return widowed !== undefined && lovers.some(falls)
        ? [...deaths, { seat: widowed, cause: 'love' }]
        : deaths;
};

export type Outcome = { out: number } | { tied: number[] } | { spared: true };

/** Most votes leaves, as long as the blank vote has fewer. */
export const countVotes = (votes: Record<number, number>): Outcome => {
    const named = Object.fromEntries(Object.entries(votes).filter(([, seat]) => seat !== BLANK));
    const blanks = Object.keys(votes).length - Object.keys(named).length;
    const { counts, leaders } = tally(named);
    const [first] = leaders;
    if (first === undefined || blanks >= counts[first]) return { spared: true };
    return leaders.length === 1 ? { out: first } : { tied: leaders };
};

/* ------------------------------------------------------------------ the engine */

const SECOND = 1_000;
/** The first night has more to read, and Cupid picks two. */
const FIRST_NIGHT_MS = 120 * SECOND;
const NIGHT_MS = 75 * SECOND;
const DAWN_MS = 50 * SECOND;
const VOTE_MS = 75 * SECOND;
const HUNTER_MS = 45 * SECOND;

/** How long this phase lasts, or 0 when it waits for the host. */
export const limitOf = (game: Pick<Game, 'phase' | 'log' | 'rules'>): number => {
    switch (game.phase) {
        case 'night':
            return dayOf(game) === 1 ? FIRST_NIGHT_MS : NIGHT_MS;
        case 'dawn':
            return DAWN_MS;
        case 'debate':
            return game.rules.debateSeconds * SECOND;
        case 'vote':
            return VOTE_MS;
        case 'hunter':
            return HUNTER_MS;
        default:
            return 0;
    }
};

const enter = (game: Game, phase: Phase, now: number, changes: Partial<Game> = {}): Game => {
    const next: Game = { ...game, ...changes, phase, step: game.step + 1 };
    const limit = limitOf(next);
    return { ...next, endsAt: limit > 0 ? now + limit : null };
};

const EMPTY_CHAPTER: Chapter = {
    couple: null,
    attack: null,
    look: null,
    saved: false,
    poison: null,
    deaths: [],
    spared: false,
};

const editChapter = (log: Chapter[], edit: (chapter: Chapter) => Partial<Chapter>): Chapter[] =>
    log.map((chapter, index) =>
        index === log.length - 1 ? { ...chapter, ...edit(chapter) } : chapter,
    );

/** Take these players out, note it down and find out whether the hunter was among them. */
const fall = (game: Game, deaths: Death[]): Partial<Game> => {
    const alive = game.alive.filter((seat) => !deaths.some((death) => death.seat === seat));
    const hunter = deaths.find(({ seat }) => game.roles[seat] === 'cazador');
    return {
        alive,
        fallen: deaths,
        hunter: hunter && alive.length > 0 ? hunter.seat : null,
        log: editChapter(game.log, (chapter) => ({ deaths: [...chapter.deaths, ...deaths] })),
    };
};

const startNight = (game: Game, question: string, now: number): Game =>
    enter(game, 'night', now, {
        question,
        pointed: [],
        leaning: null,
        ballot: null,
        candidates: null,
        fallen: [],
        log: [...game.log, EMPTY_CHAPTER],
    });

/** Where the news on screen lead to. */
export const afterNews = (game: Game): Phase => {
    if (game.hunter !== null) return 'hunter';
    if (winnerOf(game)) return 'final';
    return game.ballot === null ? 'debate' : 'night';
};

const closeNight = (game: Game, answers: Answers, roll: number, now: number): Game => {
    const { leaders } = tally(attackVotes(game, answers));
    const attack = leaders[Math.min(leaders.length - 1, Math.floor(roll * leaders.length))] ?? null;
    const pointing: Record<number, number> = {};
    let look: number | null = null;
    let couple: Couple | null = null;
    for (const [key, picks] of Object.entries(answers.picks)) {
        const task = taskOf(game, Number(key));
        if (task === 'question') pointing[Number(key)] = picks[0];
        if (task === 'look') look = picks[0];
        if (task === 'couple') couple = [picks[0], picks[1]];
    }
    return enter(game, 'dawn', now, {
        lovers: couple ?? game.lovers,
        pointed: tally(pointing).leaders,
        log: editChapter(game.log, () => ({ attack, look, couple })),
    });
};

const closeDawn = (game: Game, answers: Answers, now: number): Game => {
    let saved = false;
    let poison: number | null = null;
    let balance = 0;
    for (const [key, move] of Object.entries(answers.dawn)) {
        if (move.kind === 'save') saved = true;
        if (move.kind === 'poison') poison = move.target;
        // The witch's «nothing» is not an opinion about anything.
        if (taskOf(game, Number(key)) !== 'either') continue;
        balance += move.kind === 'a' ? 1 : -1;
    }
    const attack = chapterOf(game)?.attack ?? null;
    const noted: Game = { ...game, log: editChapter(game.log, () => ({ saved, poison })) };
    const deaths = resolveNight({
        alive: game.alive,
        lovers: game.lovers,
        attack,
        saved,
        poison,
    });
    return enter(noted, 'morning', now, {
        ...fall(noted, deaths),
        leaning: balance === 0 ? null : balance > 0 ? 'a' : 'b',
    });
};

const closeVote = (game: Game, answers: Answers, now: number): Game => {
    const ballot = answers.votes;
    const outcome = countVotes(ballot);
    if ('tied' in outcome && game.rules.runoff && game.candidates === null) {
        return enter(game, 'vote', now, { candidates: outcome.tied });
    }
    if ('out' in outcome) {
        const deaths = withGrief([{ seat: outcome.out, cause: 'vote' }], game.alive, game.lovers);
        return enter(game, 'verdict', now, { ...fall(game, deaths), ballot });
    }
    return enter(game, 'verdict', now, {
        ballot,
        fallen: [],
        log: editChapter(game.log, () => ({ spared: true })),
    });
};

const closeHunter = (game: Game, answers: Answers, now: number): Game => {
    const target = game.hunter === null ? BLANK : (answers.votes[game.hunter] ?? BLANK);
    const deaths: Death[] =
        target === BLANK
            ? []
            : withGrief([{ seat: target, cause: 'hunter' }], game.alive, game.lovers);
    return enter(game, 'shot', now, { ...fall(game, deaths), hunter: null });
};

const close = (game: Game, action: Extract<Action, { type: 'close' }>): Game => {
    const { answers, roll, question, now } = action;
    switch (game.phase) {
        case 'cards':
            return startNight(game, question, now);
        case 'night':
            return closeNight(game, answers, roll, now);
        case 'dawn':
            return closeDawn(game, answers, now);
        case 'debate':
            return enter(game, 'vote', now, { candidates: null });
        case 'vote':
            return closeVote(game, answers, now);
        case 'hunter':
            return closeHunter(game, answers, now);
        case 'morning':
        case 'verdict':
        case 'shot': {
            const next = afterNews(game);
            return next === 'night' ? startNight(game, question, now) : enter(game, next, now);
        }
        case 'final':
            return game;
    }
};

/** They have gone home: no shot, and no broken heart for whoever stays. */
const leave = (game: Game, seat: number): Game => {
    if (game.phase === 'final' || !game.alive.includes(seat)) return game;
    const next: Game = {
        ...game,
        alive: game.alive.filter((other) => other !== seat),
        lovers: game.lovers?.includes(seat) ? null : game.lovers,
        candidates: game.candidates?.filter((other) => other !== seat) ?? null,
        log: editChapter(game.log, (chapter) => ({
            deaths: [...chapter.deaths, { seat, cause: 'left' }],
        })),
    };
    // With news on screen or a shot pending, the result comes after them.
    const waits =
        game.phase === 'morning' ||
        game.phase === 'verdict' ||
        game.phase === 'shot' ||
        game.phase === 'hunter';
    return !waits && winnerOf(next)
        ? { ...next, phase: 'final', step: next.step + 1, endsAt: null }
        : next;
};

/** Closing this phase starts a night, so it needs a question. */
export const leadsToNight = (game: Game): boolean =>
    game.phase === 'cards' ||
    ((game.phase === 'verdict' || game.phase === 'shot') && afterNews(game) === 'night');

export const createGame = (
    players: LivePlayer[],
    rules: Rules,
    deal: Deal,
    firstStep = 1,
): Game => ({
    phase: 'cards',
    step: firstStep,
    firstStep,
    seed: deal.seed,
    rules,
    players,
    roles: deal.roles,
    alive: players.map(({ seat }) => seat),
    lovers: null,
    hunter: null,
    candidates: null,
    ballot: null,
    fallen: [],
    question: '',
    pointed: [],
    leaning: null,
    endsAt: null,
    log: [],
});

export const reducer = (game: Game, action: Action): Game => {
    switch (action.type) {
        case 'close':
            // A timer, a tap and the last phone may all close the same phase.
            return action.step === game.step ? close(game, action) : game;
        case 'leave':
            return leave(game, action.seat);
        case 'restart':
            return createGame(game.players, game.rules, action.deal, game.step + 1);
    }
};

/** Channels only go up to 999: past this, a rematch has to go through the lobby. */
const LAST_START = 800;
export const canRestart = (game: Pick<Game, 'step'>): boolean => game.step < LAST_START;

/* ------------------------------------------------------------------ after a reload */

/** `{ [seat]: V }`, or null when any entry is off. */
const readRecord = <V>(
    value: unknown,
    accepts: (entry: unknown) => entry is V,
): Record<number, V> | null => {
    if (!isRecord(value)) return null;
    const out: Record<number, V> = {};
    for (const [key, entry] of Object.entries(value)) {
        if (!isSeat(Number(key)) || !accepts(entry)) return null;
        out[Number(key)] = entry;
    }
    return out;
};

const readSeats = (value: unknown, among: readonly number[]): number[] | null =>
    Array.isArray(value) &&
    value.every((seat) => isSeat(seat) && among.includes(seat)) &&
    new Set(value).size === value.length
        ? value
        : null;

const readCouple = (value: unknown, among: readonly number[]): Couple | null => {
    const seats = readSeats(value, among);
    return seats?.length === 2 ? [seats[0], seats[1]] : null;
};

const CAUSES: readonly Cause[] = ['wolves', 'poison', 'love', 'vote', 'hunter', 'left'];

const readDeaths = (value: unknown, among: readonly number[]): Death[] | null => {
    if (!Array.isArray(value)) return null;
    const deaths: Death[] = [];
    for (const entry of value) {
        if (!isRecord(entry) || !isSeat(entry.seat) || !among.includes(entry.seat)) return null;
        const cause = CAUSES.find((known) => known === entry.cause);
        if (!cause) return null;
        deaths.push({ seat: entry.seat, cause });
    }
    return deaths;
};

const readChapter = (value: unknown, among: readonly number[]): Chapter | null => {
    if (!isRecord(value)) return null;
    const isTarget = (seat: unknown): seat is number | null =>
        seat === null || (isSeat(seat) && among.includes(seat));
    const deaths = readDeaths(value.deaths, among);
    const couple = readCouple(value.couple, among);
    const { attack, look, poison, saved, spared } = value;
    if (!deaths || (value.couple !== null && !couple)) return null;
    if (!isTarget(attack) || !isTarget(look) || !isTarget(poison)) return null;
    if (typeof saved !== 'boolean' || typeof spared !== 'boolean') return null;
    return { couple, attack, look, saved, poison, deaths, spared };
};

const readRules = (value: unknown): Rules | null => {
    if (!isRecord(value) || !isRecord(value.specials)) return null;
    const { wolves, specials, debateSeconds, calmStart, runoff, reveal } = value;
    const { vidente, bruja, cazador, cupido } = specials;
    if (wolves !== null && !isSeat(wolves)) return null;
    if (!isCount(debateSeconds)) return null;
    if (typeof calmStart !== 'boolean' || typeof runoff !== 'boolean') return null;
    if (typeof reveal !== 'boolean') return null;
    if (typeof vidente !== 'boolean' || typeof bruja !== 'boolean') return null;
    if (typeof cazador !== 'boolean' || typeof cupido !== 'boolean') return null;
    return {
        wolves,
        specials: { vidente, bruja, cazador, cupido },
        debateSeconds,
        calmStart,
        runoff,
        reveal,
    };
};

/** Rebuild a game from this device's storage, or null if any of it doesn't add up. */
export const reviveGame = (raw: unknown): Game | null => {
    if (!isRecord(raw)) return null;
    const { players, step, firstStep, seed, question, leaning, endsAt } = raw;
    const phase = PHASES.find((known) => known === raw.phase);
    if (!phase || !isSeat(step) || !isSeat(firstStep) || !isCount(seed)) return null;
    if (!Array.isArray(players) || players.length === 0 || !players.every(isLivePlayer)) {
        return null;
    }
    const seats = players.map(({ seat }) => seat);
    const rules = readRules(raw.rules);
    const roles = readRecord(raw.roles, isRole);
    const alive = readSeats(raw.alive, seats);
    const pointed = readSeats(raw.pointed, seats);
    const fallen = readDeaths(raw.fallen, seats);
    const lovers = readCouple(raw.lovers, seats);
    const candidates = readSeats(raw.candidates, seats);
    const ballot = readRecord(raw.ballot, isCount);
    if (!rules || !roles || !alive || !pointed || !fallen || !Array.isArray(raw.log)) return null;
    if (!seats.every((seat) => roles[seat] !== undefined)) return null;
    if (raw.lovers !== null && !lovers) return null;
    if (raw.candidates !== null && !candidates) return null;
    if (raw.ballot !== null && !ballot) return null;
    const hunter = raw.hunter;
    if (hunter !== null && (!isSeat(hunter) || !seats.includes(hunter))) return null;
    if (typeof question !== 'string') return null;
    if (leaning !== null && leaning !== 'a' && leaning !== 'b') return null;
    if (endsAt !== null && typeof endsAt !== 'number') return null;
    const log: Chapter[] = [];
    for (const entry of raw.log) {
        const chapter = readChapter(entry, seats);
        if (!chapter) return null;
        log.push(chapter);
    }

    const game: Game = {
        phase,
        step,
        firstStep,
        seed,
        rules,
        players,
        roles,
        alive,
        lovers,
        hunter,
        candidates,
        ballot,
        fallen,
        question,
        pointed,
        leaning,
        endsAt,
        log,
    };
    // What each phase can't do without. Only the cards and leaving during them come before a night.
    if (phase !== 'cards' && phase !== 'final' && log.length === 0) return null;
    if (phase === 'hunter' && hunter === null) return null;
    if (phase === 'final' && !winnerOf(game)) return null;
    return game;
};

/* ------------------------------------------------------------------ dice */

export const shuffle = <T>(items: readonly T[], random: () => number = Math.random): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

export const rollDeal = (
    players: readonly LivePlayer[],
    rules: Pick<Rules, 'wolves' | 'specials'>,
): Deal => {
    const cards = shuffle(compose(players.length, rules));
    return {
        seed: Math.floor(Math.random() * 1_000_000),
        roles: Object.fromEntries(players.map(({ seat }, index) => [seat, cards[index]])),
    };
};

/** The cards in play, most dangerous first. */
export const castOf = (roles: Record<number, Role>): { role: Role; count: number }[] =>
    ROLE_IDS.map((role) => ({
        role,
        count: Object.values(roles).filter((dealt) => dealt === role).length,
    })).filter(({ count }) => count > 0);
