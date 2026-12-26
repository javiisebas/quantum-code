/** «Ana, Bea y Carlos». */
export const listNames = (names: readonly string[], joiner: 'y' | 'o' = 'y'): string =>
    names.length < 2
        ? (names[0] ?? '')
        : `${names.slice(0, -1).join(', ')} ${joiner} ${names.at(-1)}`;

export const pointsLabel = (points: number): string =>
    Math.abs(points) === 1 ? `${points} punto` : `${points} puntos`;

export const votesLabel = (votes: number): string => (votes === 1 ? '1 voto' : `${votes} votos`);

export const hitsLabel = (hits: number): string => (hits === 1 ? '1 acierto' : `${hits} aciertos`);
