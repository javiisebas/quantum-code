import type { LivePlayer } from '../_shared/live/live-session';
import { listNames } from '../_shared/text';
import { type Either, eitherOf, taleOf } from './content';
import {
    type Answers,
    BLANK,
    canBeVoted,
    castOf,
    type Chapter,
    chapterOf,
    dayOf,
    type Death,
    type Game,
    isSettled,
    isWolf,
    limitOf,
    nonceOf,
    type Phase,
    potionsOf,
    type Task,
    taskOf,
    type Winner,
    winnerOf,
    winningSeats,
} from './domain';
import { type Role, ROLES } from './roles';

/** What each screen may know. Everything that leaves the host's device is built here. */

/* ------------------------------------------------------------------ the whole room */

/** Two people found at dawn look the same whoever did it: a poisoning would give the witch away. */
export interface PublicDeath {
    seat: number;
    cause: 'night' | 'love' | 'vote' | 'hunter';
}

export interface StoryPart {
    title: string;
    lines: string[];
}

export interface WerewolfState {
    phase: Phase;
    nonce: string;
    /** The round phones send their answers to. */
    inputRound: number;
    /** The round each phone reads its own secret from. The same for the whole game. */
    secretRound: number;
    players: LivePlayer[];
    alive: number[];
    day: number;
    /** The cards in play, never whose they are. */
    cast: { role: Role; count: number }[];
    /** Cards everybody has seen. All of them at the end. */
    roles: Record<number, Role>;
    /** What the narrator says now. */
    tale: string;
    endsAt: number | null;
    limitMs: number;
    /** How many have finished. At night this is all the room gets: a name would be a clue. */
    ready: number;
    /** Who has finished, where it says nothing about their card. */
    done: number[];
    question: string;
    either: Either;
    curiosities: string[];
    fallen: PublicDeath[];
    hunter: number | null;
    candidates: number[] | null;
    ballot: Record<number, number> | null;
    reveals: boolean;
    winner: Winner | null;
    winners: number[];
    story: StoryPart[];
}

export const nameIn = (game: Pick<Game, 'players'>, seat: number): string =>
    game.players.find((player) => player.seat === seat)?.name ?? '';

const publicDeaths = (deaths: Death[]): PublicDeath[] => {
    const found = deaths
        .filter(({ cause }) => cause === 'wolves' || cause === 'poison')
        .map(({ seat }): PublicDeath => ({ seat, cause: 'night' }))
        .sort((a, b) => a.seat - b.seat);
    const rest = deaths.flatMap(({ seat, cause }): PublicDeath[] =>
        cause === 'love' || cause === 'vote' || cause === 'hunter' ? [{ seat, cause }] : [],
    );
    return [...found, ...rest];
};

const publicRoles = (game: Game): Record<number, Role> => {
    if (game.phase === 'final') return game.roles;
    // The hunter's last shot gives the card away, whatever the rules say.
    const isShooting = (seat: number) => game.phase === 'hunter' && game.hunter === seat;
    return Object.fromEntries(
        game.players
            .filter(({ seat }) => !game.alive.includes(seat))
            .filter(({ seat }) => game.rules.reveal || isShooting(seat))
            .map(({ seat }) => [seat, game.roles[seat]]),
    );
};

export const WINNER_TEXT: Record<Winner, { title: string; reason: string; emoji: string }> = {
    village: {
        title: 'Gana el pueblo',
        reason: 'No queda ni un lobo. Se puede volver a tender la ropa de noche.',
        emoji: '🏡',
    },
    wolves: {
        title: 'Ganan los lobos',
        reason: 'Ya son tantos como los demás. El pueblo cambia de dueños y de dieta.',
        emoji: '🐺',
    },
    lovers: {
        title: 'Gana el amor',
        reason: 'Un lobo y alguien del pueblo, solos contra todos. Mañana se mudan.',
        emoji: '💘',
    },
    nobody: {
        title: 'No gana nadie',
        reason: 'El pueblo se ha quedado vacío. Buen momento para comprar casa.',
        emoji: '🍂',
    },
};

const taleIn = (game: Game): string => {
    const { seed, phase } = game;
    const day = dayOf(game);
    const names = game.fallen.map(({ seat }) => nameIn(game, seat));
    switch (phase) {
        case 'cards':
            return 'Mirad vuestra carta y que no la vea nadie.';
        case 'night':
            return taleOf('night', seed, day);
        case 'dawn':
            return taleOf('dawn', seed, day);
        case 'morning':
            return taleOf(
                names.length === 0 ? 'quiet' : names.length === 1 ? 'one' : 'many',
                seed,
                day,
                names,
            );
        case 'debate':
            return 'Toca debatir. Acusad con cariño.';
        case 'vote':
            return game.candidates
                ? `Empate. Se vuelve a votar entre ${listNames(canBeVoted(game).map((seat) => nameIn(game, seat)))}.`
                : 'A votar. ¿Quién sale del pueblo?';
        case 'verdict':
            return names.length === 0
                ? taleOf('spared', seed, day)
                : taleOf('out', seed, day, names.slice(0, 1));
        case 'hunter':
            return `${nameIn(game, game.hunter ?? BLANK)} era el cazador y le queda un disparo.`;
        case 'shot':
            return names.length === 0
                ? 'El cazador baja el arma. Un gesto muy elegante.'
                : `El cazador no se va sin compañía: ${names[0]} también deja el pueblo.`;
        case 'final': {
            const winner = winnerOf(game);
            return winner ? `${WINNER_TEXT[winner].title}. ${WINNER_TEXT[winner].reason}` : '';
        }
    }
};

/** More names than this is not an answer. */
const MAX_POINTED = 3;

const curiositiesOf = (game: Game): string[] => {
    if (game.phase !== 'morning' && game.phase !== 'debate') return [];
    const { pointed, leaning, question } = game;
    const either = eitherOf(game.seed, dayOf(game));
    const lines: string[] = [];
    if (pointed.length > 0) {
        const names = listNames(pointed.map((seat) => nameIn(game, seat)));
        lines.push(
            `${question} ${pointed.length > MAX_POINTED ? 'El pueblo no se aclara.' : `El pueblo dice: ${names}.`}`,
        );
    }
    if (leaning) lines.push(`${either.text} Lo más elegido: «${either[leaning]}».`);
    return lines;
};

const DEATH_LINE: Record<Death['cause'], (name: string, card: string) => string> = {
    wolves: (name, card) => `🌅 Amaneció sin ${name} (${card}).`,
    poison: (name, card) => `🌅 Amaneció sin ${name} (${card}).`,
    love: (name, card) => `💔 ${name} (${card}) se fue detrás por amor.`,
    vote: (name, card) => `🗳️ El pueblo echó a ${name} (${card}).`,
    hunter: (name, card) => `🏹 El cazador se llevó a ${name} (${card}).`,
    left: (name, card) => `🚪 ${name} (${card}) se marchó de la partida.`,
};

const chapterLines = (game: Game, chapter: Chapter, night: number): string[] => {
    const name = (seat: number) => nameIn(game, seat);
    const card = (seat: number) => ROLES[game.roles[seat]].label.toLowerCase();
    const { couple, look, attack, saved, poison, deaths, spared } = chapter;
    const lines: string[] = [];
    if (couple) lines.push(`💘 Cupido unió a ${name(couple[0])} y ${name(couple[1])}.`);
    if (look !== null) lines.push(`🔮 La carta de ${name(look)} quedó a la vista: ${card(look)}.`);
    if (attack !== null) lines.push(`🐺 Los lobos fueron a por ${name(attack)}.`);
    else if (night === 1 && game.rules.calmStart) lines.push('🌙 Los lobos se presentaron.');
    if (saved) lines.push('🧪 La bruja gastó su poción de salvar.');
    if (poison !== null) lines.push(`🧪 La bruja envenenó a ${name(poison)}.`);
    for (const { seat, cause } of deaths) lines.push(DEATH_LINE[cause](name(seat), card(seat)));
    if (spared) lines.push('🗳️ El pueblo votó y no salió nadie.');
    return lines;
};

export const storyOf = (game: Game): StoryPart[] =>
    game.log.map((chapter, index) => ({
        title: `Noche ${index + 1}`,
        lines: chapterLines(game, chapter, index + 1),
    }));

export const publicStateOf = (
    game: Game,
    answers: Answers,
    bucket: (step: number) => number,
): WerewolfState => {
    const { phase } = game;
    const isNight = phase === 'night' || phase === 'dawn';
    const isFinal = phase === 'final';
    // Everybody has answered but the pack is split: count it as one more to wait for.
    const waiting = isNight && !isSettled(game, answers) ? game.alive.length - 1 : Infinity;
    return {
        phase,
        nonce: nonceOf(game),
        inputRound: bucket(game.step),
        secretRound: bucket(game.firstStep),
        players: game.players,
        alive: game.alive,
        day: dayOf(game),
        cast: castOf(game.roles),
        roles: publicRoles(game),
        tale: taleIn(game),
        endsAt: game.endsAt,
        limitMs: limitOf(game),
        ready: Math.min(answers.done.length, waiting),
        done: isNight ? [] : answers.done,
        question: phase === 'night' ? game.question : '',
        either: eitherOf(game.seed, dayOf(game)),
        curiosities: curiositiesOf(game),
        fallen: publicDeaths(game.fallen),
        hunter: phase === 'hunter' ? game.hunter : null,
        candidates: game.candidates,
        ballot: phase === 'verdict' ? game.ballot : null,
        reveals: game.rules.reveal,
        winner: isFinal ? winnerOf(game) : null,
        winners: isFinal ? winningSeats(game) : [],
        story: isFinal ? storyOf(game) : [],
    };
};

/* ------------------------------------------------------------------ one phone */

export interface SeatSecret {
    /** The phase the task belongs to. The rest holds for the whole game. */
    nonce: string;
    role: Role;
    /** The other wolves, for a wolf. */
    pack: number[];
    lover: number | null;
    /** The cards the seer has seen, last one last. */
    seen: { seat: number; role: Role; night: number }[];
    potions: { life: boolean; death: boolean } | null;
    task: Task | null;
    /** Before dawn: who was attacked, for the pack and for a witch who can still help. */
    prey: number | null;
    /** What the rest of the pack is pointing at, live. */
    packVotes: Record<number, number>;
    /** What this phone has already said tonight, so a reload does not forget it. */
    mine: number[];
    done: boolean;
    /** For whoever is out: they see everything and can do nothing. */
    ghost: Ghost | null;
}

export interface Ghost {
    roles: Record<number, Role>;
    lovers: number[];
    /** What is going on in the dark right now. */
    moves: string[];
}

const ghostMoves = (game: Game, answers: Answers): string[] => {
    const name = (seat: number) => nameIn(game, seat);
    if (game.phase === 'night') {
        return Object.entries(answers.picks).flatMap(([key, picks]) => {
            const seat = Number(key);
            const targets = listNames(picks.map(name));
            switch (taskOf(game, seat)) {
                case 'attack':
                    return [`🐺 ${name(seat)} señala a ${targets}`];
                case 'look':
                    return [`🔮 ${name(seat)} mira a ${targets}`];
                case 'couple':
                    return [`💘 ${name(seat)} une a ${targets}`];
                default:
                    return [];
            }
        });
    }
    if (game.phase !== 'dawn') return [];
    const attack = chapterOf(game)?.attack ?? null;
    const moves = attack === null ? [] : [`🐺 La presa es ${name(attack)}`];
    for (const [key, move] of Object.entries(answers.dawn)) {
        const witch = name(Number(key));
        if (move.kind === 'save') moves.push(`🧪 ${witch} salva a la presa`);
        if (move.kind === 'poison') moves.push(`🧪 ${witch} envenena a ${name(move.target)}`);
    }
    return moves;
};

const secretOf = (game: Game, answers: Answers, seat: number): SeatSecret => {
    const role = game.roles[seat];
    const { phase, lovers } = game;
    const isAlive = game.alive.includes(seat);
    const task = taskOf(game, seat);
    const wolf = isWolf(game, seat);
    const pack = wolf
        ? game.players.map((player) => player.seat).filter((o) => o !== seat && isWolf(game, o))
        : [];
    const attack = chapterOf(game)?.attack ?? null;
    const potions = role === 'bruja' ? potionsOf(game) : null;
    const packVotes: Record<number, number> = {};
    if (task === 'attack') {
        for (const other of pack) {
            const picks = answers.picks[other];
            if (picks) packVotes[other] = picks[0];
        }
    }
    const seen =
        role === 'vidente'
            ? game.log.flatMap(({ look }, index) =>
                  look === null ? [] : [{ seat: look, role: game.roles[look], night: index + 1 }],
              )
            : [];
    return {
        nonce: nonceOf(game),
        role,
        pack,
        lover: lovers?.includes(seat) ? (lovers.find((other) => other !== seat) ?? null) : null,
        seen,
        potions,
        task,
        prey: phase === 'dawn' && isAlive && (wolf || potions?.life) ? attack : null,
        packVotes,
        mine: answers.picks[seat] ?? [],
        done: answers.done.includes(seat),
        // The hunter still has something to decide, and must do it as blind as before.
        ghost:
            isAlive || game.hunter === seat
                ? null
                : {
                      roles: game.roles,
                      lovers: lovers ? [...lovers] : [],
                      moves: ghostMoves(game, answers),
                  },
    };
};

export const secretsOf = (game: Game, answers: Answers): Record<number, SeatSecret> =>
    Object.fromEntries(game.players.map(({ seat }) => [seat, secretOf(game, answers, seat)]));
