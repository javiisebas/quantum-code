import { accentOf } from '../_shared/accents';
import { garabatoManifest } from './manifest';

export const acc = accentOf(garabatoManifest.accent);

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

export const pointsLabel = (points: number): string =>
    points === 1 ? '1 punto' : `${points} puntos`;
