import type { GameContent, GameManifest, GamePack, GameSetting } from '@/games/types';

export type SettingValue = string | number | boolean;

/** What the host chose, as remembered on this device. */
export interface OptionPreferences {
    settings: Record<string, SettingValue>;
    /** Packs the host switched on. May be empty: someone who only wants their own words. */
    packs: string[];
    /** «Lo vuestro» exactly as typed, so a rejected line can be corrected later. */
    customText: string;
}

/** The slice of a manifest the options need. */
export type OptionsManifest = Pick<GameManifest, 'settings' | 'packs'>;

export const MAX_CUSTOM_TEXT = 20_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isOnStep = (value: number, min: number, step: number): boolean => {
    const steps = (value - min) / step;
    return Math.abs(steps - Math.round(steps)) < 1e-6;
};

/** The stored value if the setting still accepts it, or its default. */
const settingValue = (setting: GameSetting, stored: unknown): SettingValue => {
    switch (setting.kind) {
        case 'choice':
            return typeof stored === 'string' && setting.options.some((o) => o.value === stored)
                ? stored
                : setting.default;
        case 'toggle':
            return typeof stored === 'boolean' ? stored : setting.default;
        case 'number':
            return typeof stored === 'number' &&
                Number.isFinite(stored) &&
                stored >= setting.min &&
                stored <= setting.max &&
                isOnStep(stored, setting.min, setting.step ?? 1)
                ? stored
                : setting.default;
    }
};

const firstPack = (packs: GamePack[]): string[] => packs.slice(0, 1).map((pack) => pack.id);

const packChoice = (packs: GamePack[], stored: unknown): string[] => {
    if (!Array.isArray(stored)) return firstPack(packs);
    const known = packs.filter((pack) => stored.includes(pack.id)).map((pack) => pack.id);
    // An empty list is a choice; a list of packs that no longer exist is not.
    return known.length === 0 && stored.length > 0 ? firstPack(packs) : known;
};

/** Turn whatever localStorage held into preferences this version of the game accepts. */
export const parsePreferences = (manifest: OptionsManifest, raw: unknown): OptionPreferences => {
    const stored: Record<string, unknown> = isRecord(raw) ? raw : {};
    const settings: Record<string, unknown> = isRecord(stored.settings) ? stored.settings : {};
    return {
        settings: Object.fromEntries(
            (manifest.settings ?? []).map((setting) => [
                setting.id,
                settingValue(
                    setting,
                    Object.hasOwn(settings, setting.id) ? settings[setting.id] : undefined,
                ),
            ]),
        ),
        packs: packChoice(manifest.packs ?? [], stored.packs),
        customText:
            typeof stored.customText === 'string'
                ? stored.customText.slice(0, MAX_CUSTOM_TEXT)
                : '',
    };
};

export interface CustomCards<T> {
    items: T[];
    /** Lines the game could not read. */
    rejected: string[];
    /** Lines that repeat an earlier one. */
    repeated: number;
    /** Good lines beyond the game's maximum. */
    overflow: number;
}

export const parseCustomCards = <T>(
    content: GameContent<T> | undefined,
    text: string,
): CustomCards<T> => {
    const result: CustomCards<T> = { items: [], rejected: [], repeated: 0, overflow: 0 };
    const custom = content?.custom;
    if (!content || !custom) return result;

    const seen = new Set<string>();
    for (const rawLine of text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        const item = custom.parseLine(line);
        if (item === null) {
            result.rejected.push(line);
            continue;
        }
        const id = content.idOf(item);
        if (seen.has(id)) {
            result.repeated++;
        } else if (result.items.length >= custom.maxItems) {
            result.overflow++;
        } else {
            seen.add(id);
            result.items.push(item);
        }
    }
    return result;
};

export interface Deck<T> {
    /** Every distinct card in play. */
    items: T[];
    /** Packs in play, which is not always what was chosen: see `fallback`. */
    activePacks: string[];
    /** The first pack is on although it was not chosen, because the rest did not reach `minItems`. */
    fallback: boolean;
    custom: CustomCards<T>;
}

export const resolveDeck = <T>(
    manifest: OptionsManifest,
    content: GameContent<T> | undefined,
    preferences: OptionPreferences,
): Deck<T> => {
    const custom = parseCustomCards(content, preferences.customText);
    if (!content) return { items: [], activePacks: [], fallback: false, custom };

    const collect = (packs: string[]): T[] => {
        const byId = new Map<string, T>();
        for (const item of [...packs.flatMap((id) => content.packs[id] ?? []), ...custom.items]) {
            const id = content.idOf(item);
            if (!byId.has(id)) byId.set(id, item);
        }
        return [...byId.values()];
    };

    const declared = manifest.packs ?? [];
    if (declared.length === 0) {
        const activePacks = Object.keys(content.packs);
        return { items: collect(activePacks), activePacks, fallback: false, custom };
    }

    const items = collect(preferences.packs);
    const [first] = firstPack(declared);
    if (items.length >= content.minItems || preferences.packs.includes(first)) {
        return { items, activePacks: preferences.packs, fallback: false, custom };
    }
    const activePacks = [first, ...preferences.packs];
    return { items: collect(activePacks), activePacks, fallback: true, custom };
};

export interface SettingsReader {
    number(id: string): number;
    flag(id: string): boolean;
    choice(id: string): string;
}

/** Asking for a setting the manifest does not declare is a bug in the game, so it throws. */
export const createSettingsReader = (values: Record<string, SettingValue>): SettingsReader => {
    const read = (id: string): SettingValue | undefined =>
        Object.hasOwn(values, id) ? values[id] : undefined;
    const fail = (id: string, kind: string): never => {
        throw new Error(`Setting "${id}" is not a ${kind} in this game's manifest`);
    };
    return {
        number: (id) => {
            const value = read(id);
            return typeof value === 'number' ? value : fail(id, 'number');
        },
        flag: (id) => {
            const value = read(id);
            return typeof value === 'boolean' ? value : fail(id, 'toggle');
        },
        choice: (id) => {
            const value = read(id);
            return typeof value === 'string' ? value : fail(id, 'choice');
        },
    };
};

const settingSummary = (setting: GameSetting, value: SettingValue): string => {
    switch (setting.kind) {
        case 'choice': {
            const chosen = setting.options.find((option) => option.value === value);
            return `${setting.label}: ${chosen?.label ?? value}`;
        }
        case 'toggle':
            return value ? setting.label : `${setting.label}: no`;
        case 'number':
            return `${setting.label}: ${value}${setting.unit ? ` ${setting.unit}` : ''}`;
    }
};

const packSummary = (labels: string[]): string => {
    if (labels.length <= 2) return labels.join(' y ');
    return `${labels[0]} y ${labels.length - 1} packs más`;
};

/** One line for the lobby: the packs in play and only the settings that were changed. */
export const summarizeOptions = <T>(
    manifest: OptionsManifest,
    preferences: OptionPreferences,
    deck: Deck<T>,
): string => {
    const parts: string[] = [];
    const labels = (manifest.packs ?? [])
        .filter((pack) => deck.activePacks.includes(pack.id))
        .map((pack) => pack.label);
    if (labels.length > 0) parts.push(packSummary(labels));
    if (deck.custom.items.length > 0) parts.push(`Lo vuestro: ${deck.custom.items.length}`);
    for (const setting of manifest.settings ?? []) {
        const value = preferences.settings[setting.id];
        if (value !== undefined && value !== setting.default) {
            parts.push(settingSummary(setting, value));
        }
    }
    return parts.join(' · ');
};
