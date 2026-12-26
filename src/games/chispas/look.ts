import { accentOf } from '../_shared/accents';
import { chispasManifest } from './manifest';

export const acc = accentOf(chispasManifest.accent);

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

export const pointsLabel = (points: number): string => `${points} puntos`;

export const votesLabel = (votes: number): string => (votes === 1 ? '1 voto' : `${votes} votos`);
