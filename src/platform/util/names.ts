/** «Ana, Bea y Carlos». */
export const listNames = (names: readonly string[], joiner: 'y' | 'o' = 'y'): string =>
    names.length < 2
        ? (names[0] ?? '')
        : `${names.slice(0, -1).join(', ')} ${joiner} ${names.at(-1)}`;
