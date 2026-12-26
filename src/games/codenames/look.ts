import { accentOf } from '../_shared/accents';
import type { CardColor, CodenamesState, Team } from './domain';
import { codenamesManifest } from './manifest';

export const acc = accentOf(codenamesManifest.accent);

export interface TeamLook {
    /** «rojo», to follow «equipo». */
    name: string;
    text: string;
    chip: string;
    highlight: string;
    solidButton: string;
    confetti: string[];
}

export const TEAM_LOOK: Record<Team, TeamLook> = {
    red: {
        name: 'rojo',
        text: 'text-rose-300',
        chip: 'bg-rose-400/15 text-rose-200',
        highlight: 'bg-rose-500/15 ring-rose-400/40',
        solidButton: 'bg-rose-600 text-white hover:bg-rose-500',
        confetti: ['#e11d48', '#fb7185', '#fda4af', '#fecdd3', '#ffffff'],
    },
    blue: {
        name: 'azul',
        text: 'text-sky-300',
        chip: 'bg-sky-400/15 text-sky-200',
        highlight: 'bg-sky-500/15 ring-sky-400/40',
        solidButton: 'bg-sky-600 text-white hover:bg-sky-500',
        confetti: ['#0284c7', '#38bdf8', '#7dd3fc', '#e0f2fe', '#ffffff'],
    },
};

/** Vivid teams, a warm muted bystander and a near-black assassin with a danger edge. */
export const CARD_LOOK: Record<CardColor, string> = {
    blue: 'bg-sky-500 text-white ring-1 ring-inset ring-sky-300/40 shadow-lg shadow-sky-950/40',
    red: 'bg-rose-500 text-white ring-1 ring-inset ring-rose-300/40 shadow-lg shadow-rose-950/40',
    neutral:
        'bg-stone-300 text-stone-700 ring-1 ring-inset ring-stone-400/50 shadow-lg shadow-stone-950/20',
    assassin:
        'bg-gray-950 text-rose-50 ring-1 ring-inset ring-rose-500/60 shadow-lg shadow-black/60',
};

export const COLOR_NAME: Record<CardColor, string> = {
    red: 'rojo',
    blue: 'azul',
    neutral: 'neutral',
    assassin: 'asesino',
};

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

export const nameOf = (state: Pick<CodenamesState, 'players'>, seat: number): string =>
    state.players.find((player) => player.seat === seat)?.name ?? '';

export const guessesLabel = (count: number): string =>
    count === 1 ? 'Queda 1 intento' : `Quedan ${count} intentos`;

/** What the last card did to the turn. Empty after a clue, a pass or an undo. */
export const lastLine = (state: CodenamesState): string => {
    const { last, words, active } = state;
    if (!last) return '';
    const word = `«${words[last.index] ?? ''}»`;
    if (last.color === 'neutral') return `${word} era neutral. Cambio de turno.`;
    if (last.color === 'assassin') return `${word} era el asesino.`;
    const owner = `${word} era del ${TEAM_LOOK[last.color].name}.`;
    if (last.color !== last.team) return `${owner} ¡Menudo regalo!`;
    return active === last.team ? `${owner} ¡Bien!` : `${owner} Y no quedan intentos.`;
};

export const endingLine = (state: CodenamesState): string => {
    const { winner, ending } = state;
    if (!winner) return '';
    const loser = TEAM_LOOK[winner === 'red' ? 'blue' : 'red'].name;
    if (ending === 'assassin') return `El equipo ${loser} ha tocado al asesino.`;
    if (ending === 'gift') return `El equipo ${loser} le ha destapado la última. Qué detalle.`;
    return 'Ha encontrado todas sus palabras.';
};
