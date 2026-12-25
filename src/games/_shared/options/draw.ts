/**
 * Draw cards without repeating until the deck is spent.
 *
 * `used` is the memory: ids already dealt, oldest first. It belongs to the game and not to one
 * selection of packs, so ids outside the current deck are carried over untouched: switching a pack
 * off and on again does not bring its cards back early.
 */
export interface DrawResult<T> {
    items: T[];
    used: string[];
}

export interface DrawArgs<T> {
    deck: readonly T[];
    idOf: (item: T) => string;
    used: readonly string[];
    n: number;
    random?: () => number;
}

/** `n` random entries of `source`, all from different positions. */
const sample = <T>(source: readonly T[], n: number, random: () => number): T[] => {
    const pool = source.slice();
    const size = Math.min(n, pool.length);
    for (let i = 0; i < size; i++) {
        const j = i + Math.floor(random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, size);
};

/** Returns `n` distinct cards, or the whole deck when it is smaller than that. */
export const drawCards = <T>({
    deck,
    idOf,
    used,
    n,
    random = Math.random,
}: DrawArgs<T>): DrawResult<T> => {
    const byId = new Map(deck.map((item) => [idOf(item), item]));
    const wanted = n > 0 ? Math.min(Math.floor(n), byId.size) : 0;
    if (wanted === 0) return { items: [], used: [...used] };

    const usedSet = new Set(used);
    const fresh = [...byId.keys()].filter((id) => !usedSet.has(id));
    const picked = sample(fresh, wanted, random);

    const missing = wanted - picked.length;
    if (missing === 0) return finish(byId, picked, [...usedSet, ...picked]);

    // The deck is spent, so a new lap starts. It opens with the half that was dealt longest ago;
    // otherwise the last card of one lap could be the first of the next.
    const spent = [...usedSet].filter((id) => byId.has(id));
    const oldest = spent.slice(0, Math.max(missing, Math.ceil(spent.length / 2)));
    const refill = sample(oldest, missing, random);
    const elsewhere = [...usedSet].filter((id) => !byId.has(id));
    return finish(byId, [...picked, ...refill], [...elsewhere, ...picked, ...refill]);
};

const finish = <T>(byId: Map<string, T>, ids: string[], used: string[]): DrawResult<T> => ({
    items: ids.flatMap((id) => {
        const item = byId.get(id);
        return item === undefined ? [] : [item];
    }),
    used,
});
