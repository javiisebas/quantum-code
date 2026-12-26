import { accentOf } from '../_shared/accents';
import type { SpyfallState } from './domain';
import { spyfallManifest } from './manifest';

export const acc = accentOf(spyfallManifest.accent);

export const nameOf = ({ players }: Pick<SpyfallState, 'players'>, seat: number): string =>
    players.find((player) => player.seat === seat)?.name ?? '';

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

export const pointsLabel = (points: number): string =>
    points === 1 ? '1 punto' : `${points} puntos`;
