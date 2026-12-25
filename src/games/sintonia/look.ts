import { accentOf } from '../_shared/accents';
import { TEAM_NAMES, type Team } from './domain';
import { sintoniaManifest } from './manifest';

export const acc = accentOf(sintoniaManifest.accent);

/** The needle that counts. Red on every screen, as in the box: it must win over any wedge. */
export const NEEDLE = '#fb7185';
/** Somebody else's needle, or the team's while you hold your own. */
export const NEEDLE_OTHER = '#e2e8f0';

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

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

export const pointsLabel = (points: number): string =>
    points === 1 ? '1 punto' : `${points} puntos`;
