import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { GuessInput, readGuess } from './domain';

/**
 * The needle this phone last left, so a reload shows it again. In `solo` it is secret and never
 * comes back from the room. Only the latest turn matters: one key per seat, overwritten.
 */
const keyOf = (seat: number): string => `quantum:sintonia:needle:${seat}`;

export const rememberNeedle = (seat: number, guess: GuessInput): void =>
    LocalStorageHelper.setLocalStorageItem<GuessInput>(keyOf(seat), guess);

export const recallNeedle = (seat: number, nonce: string): GuessInput | null =>
    readGuess(LocalStorageHelper.getLocalStorageItem<unknown>(keyOf(seat)), nonce);
