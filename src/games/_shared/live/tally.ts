export interface Tally {
    /** Votes received, only for the seats that got any. */
    counts: Record<number, number>;
    /** Everyone sharing the most votes, by seat: one is a verdict, several a tie, none no votes. */
    leaders: number[];
}

/** Count `{ [voter]: voted }`. */
export const tally = (votes: Record<number, number>): Tally => {
    const counts: Record<number, number> = {};
    for (const voted of Object.values(votes)) counts[voted] = (counts[voted] ?? 0) + 1;
    const most = Math.max(0, ...Object.values(counts));
    const leaders = Object.keys(counts)
        .map(Number)
        .filter((seat) => counts[seat] === most)
        .sort((a, b) => a - b);
    return { counts, leaders };
};
