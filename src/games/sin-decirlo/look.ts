import { accentOf } from '../_shared/accents';
import { TEAM_NAMES, type Outcome, type Team } from './domain';
import { sinDecirloManifest } from './manifest';

export const acc = accentOf(sinDecirloManifest.accent);

export interface TeamLook {
    name: string;
    text: string;
    chip: string;
    highlight: string;
}

export const TEAM_LOOK: Record<Team, TeamLook> = {
    0: {
        name: TEAM_NAMES[0],
        text: 'text-cyan-300',
        chip: 'bg-cyan-400/15 text-cyan-200',
        highlight: 'bg-cyan-500/15 ring-cyan-400/40',
    },
    1: {
        name: TEAM_NAMES[1],
        text: 'text-orange-300',
        chip: 'bg-orange-400/15 text-orange-200',
        highlight: 'bg-orange-500/15 ring-orange-400/40',
    },
};

/** How each card ended. The mark says it as well as the colour. */
export const OUTCOME_LOOK: Record<Outcome, { mark: string; label: string; chip: string }> = {
    hit: {
        mark: '✓',
        label: 'Acertada',
        chip: 'bg-emerald-400/15 text-emerald-200 ring-emerald-400/40',
    },
    pass: { mark: '»', label: 'Pasada', chip: 'bg-white/5 text-gray-300 ring-white/15' },
    buzz: { mark: '✕', label: '¡Alto!', chip: 'bg-rose-500/15 text-rose-200 ring-rose-400/40' },
};

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

export const pointsLabel = (points: number): string =>
    Math.abs(points) === 1 ? `${points} punto` : `${points} puntos`;

export const hitsLabel = (hits: number): string => (hits === 1 ? '1 acierto' : `${hits} aciertos`);

export const signed = (points: number): string =>
    points > 0 ? `+${points}` : points < 0 ? `−${-points}` : '0';
