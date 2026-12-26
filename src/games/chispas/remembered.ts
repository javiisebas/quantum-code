import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { cleanAnswer } from './domain';

/**
 * What this phone has sent in the current phase, so a reload shows it again. The room will not
 * tell a phone its own input, and only the latest phase matters: one key, overwritten.
 */
const KEY = 'quantum:chispas:mine';

interface Remembered {
    nonce: string;
    text: string;
    done: boolean;
    picks: number[];
}

const NOTHING = { text: '', done: false, picks: [] };

/** The seat is part of the key: two tabs of one browser may be two players. */
const keyOf = (seat: number): string => `${KEY}:${seat}`;

export const remember = (seat: number, value: Partial<Remembered> & { nonce: string }): void =>
    LocalStorageHelper.setLocalStorageItem<Remembered>(keyOf(seat), { ...NOTHING, ...value });

export const recall = (seat: number, nonce: string): Omit<Remembered, 'nonce'> => {
    const stored = LocalStorageHelper.getLocalStorageItem<unknown>(keyOf(seat));
    if (typeof stored !== 'object' || stored === null) return NOTHING;
    if (!('nonce' in stored) || stored.nonce !== nonce) return NOTHING;
    const text = 'text' in stored && typeof stored.text === 'string' ? stored.text : '';
    const picks: unknown[] = 'picks' in stored && Array.isArray(stored.picks) ? stored.picks : [];
    return {
        text,
        done: 'done' in stored && stored.done === true && cleanAnswer(text) !== '',
        picks: picks.filter((pick) => typeof pick === 'number'),
    };
};
