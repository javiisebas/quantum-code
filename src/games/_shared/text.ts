export { listNames } from '@/platform/util/names';

export const pointsLabel = (points: number): string =>
    Math.abs(points) === 1 ? `${points} punto` : `${points} puntos`;

export const votesLabel = (votes: number): string => (votes === 1 ? '1 voto' : `${votes} votos`);

export const hitsLabel = (hits: number): string => (hits === 1 ? '1 acierto' : `${hits} aciertos`);
