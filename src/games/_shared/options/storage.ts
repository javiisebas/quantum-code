import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { parsePreferences, type OptionPreferences, type OptionsManifest } from './preferences';

const preferencesKey = (game: string) => `quantum:options:${game}`;
const drawnKey = (game: string) => `quantum:drawn:${game}`;

/** Far above any deck: it only stops deleted custom words from piling up for years. */
const MAX_REMEMBERED = 3_000;

export const loadPreferences = (game: string, manifest: OptionsManifest): OptionPreferences =>
    parsePreferences(
        manifest,
        LocalStorageHelper.getLocalStorageItem<unknown>(preferencesKey(game)),
    );

export const savePreferences = (game: string, preferences: OptionPreferences): void =>
    LocalStorageHelper.setLocalStorageItem(preferencesKey(game), preferences);

// Where storage is blocked or full, the memory still lasts as long as the tab.
const sessionMemory = new Map<string, string[]>();

/** Ids of the cards this device has already dealt in `game`, oldest first. */
export const loadDrawn = (game: string): string[] => {
    const inSession = sessionMemory.get(game);
    if (inSession) return inSession;
    const stored = LocalStorageHelper.getLocalStorageItem<unknown>(drawnKey(game));
    return Array.isArray(stored)
        ? stored.filter((id): id is string => typeof id === 'string').slice(-MAX_REMEMBERED)
        : [];
};

export const saveDrawn = (game: string, ids: string[]): void => {
    const kept = ids.slice(-MAX_REMEMBERED);
    sessionMemory.set(game, kept);
    LocalStorageHelper.setLocalStorageItem(drawnKey(game), kept);
};
