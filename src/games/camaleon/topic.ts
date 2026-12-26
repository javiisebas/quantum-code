/** A board: a theme and the words that belong to it. One of them will be the secret. */
export interface Topic {
    theme: string;
    words: string[];
}

export const BOARD_SIZE = 16;
export const MAX_THEME_LENGTH = 32;
export const MAX_WORD_LENGTH = 20;

/** For comparing: «Tiburón», «tiburon» and « TIBURÓN » are the same word. */
export const fold = (text: string): string =>
    text
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

const isShortText = (value: unknown, max: number): value is string =>
    typeof value === 'string' && value.trim().length > 0 && value.length <= max;

export const isTopic = (value: unknown): value is Topic => {
    if (typeof value !== 'object' || value === null) return false;
    const { theme, words } = value as { theme?: unknown; words?: unknown };
    return (
        isShortText(theme, MAX_THEME_LENGTH) &&
        Array.isArray(words) &&
        words.length === BOARD_SIZE &&
        words.every((word) => isShortText(word, MAX_WORD_LENGTH)) &&
        new Set(words.map(fold)).size === BOARD_SIZE
    );
};
