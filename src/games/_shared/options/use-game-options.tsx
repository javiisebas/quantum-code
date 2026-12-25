'use client';

import { accentOf } from '@/games/_shared/accents';
import type { GameContent, GameManifest } from '@/games/types';
import { Button } from '@/platform/ui/Button';
import { useModal } from '@/platform/ui/modal-context';
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { BiSliderAlt } from 'react-icons/bi';
import { drawCards } from './draw';
import { OptionsPanel } from './OptionsPanel';
import {
    createSettingsReader,
    parsePreferences,
    resolveDeck,
    summarizeOptions,
    type OptionPreferences,
    type SettingsReader,
} from './preferences';
import { loadDrawn, loadPreferences, saveDrawn, savePreferences } from './storage';

export interface GameOptions<T> {
    settings: SettingsReader;
    /**
     * Deal `n` distinct cards (all of them if the deck is smaller). No card comes back, not even
     * in a later round, until the deck is spent.
     */
    draw: (n: number) => T[];
    /** Every card in play, for a game that needs the whole list. */
    items: T[];
}

export interface GameOptionsState<T> {
    options: GameOptions<T>;
    /** One line for the lobby: packs in play and changed settings. Empty when there are none. */
    summary: string;
    /** False until this device's saved choice has been read. */
    ready: boolean;
    /** The «Opciones» button with its window, or null when the game has nothing to choose. */
    edit: ReactNode;
}

/**
 * A game's settings and packs, remembered per game on this device. A null manifest is accepted
 * because hooks run before a screen can bail out on an unknown game.
 */
export function useGameOptions<T>(
    manifest: GameManifest | null | undefined,
    content?: GameContent<T>,
): GameOptionsState<T> {
    const { openModal, closeModal } = useModal();
    const [preferences, setPreferences] = useState<OptionPreferences>(() =>
        parsePreferences(manifest ?? {}, null),
    );
    const [ready, setReady] = useState(false);

    // Read after mount: the server renders the defaults, and so must the first client render.
    useEffect(() => {
        if (manifest) setPreferences(loadPreferences(manifest.id, manifest));
        setReady(true);
    }, [manifest]);

    const change = useCallback(
        (next: OptionPreferences) => {
            setPreferences(next);
            if (manifest) savePreferences(manifest.id, next);
        },
        [manifest],
    );

    const deck = useMemo(
        () => resolveDeck(manifest ?? {}, content, preferences),
        [manifest, content, preferences],
    );

    const options = useMemo<GameOptions<T>>(
        () => ({
            settings: createSettingsReader(preferences.settings),
            items: deck.items,
            draw: (n) => {
                if (!manifest || !content) return [];
                const { items, used } = drawCards({
                    deck: deck.items,
                    idOf: content.idOf,
                    used: loadDrawn(manifest.id),
                    n,
                });
                saveDrawn(manifest.id, used);
                return items;
            },
        }),
        [manifest, content, preferences.settings, deck.items],
    );

    const hasOptions =
        !!manifest?.settings?.length ||
        !!content?.custom ||
        (!!content && !!manifest?.packs?.length);

    const edit =
        manifest && hasOptions ? (
            <Button
                variant="secondary"
                size="md"
                fullWidth
                isDisabled={!ready}
                startContent={<BiSliderAlt size={18} />}
                onPress={() =>
                    openModal(
                        <OptionsPanel
                            manifest={manifest}
                            content={content}
                            initial={preferences}
                            accentClass={accentOf(manifest.accent).solidButton}
                            onChange={change}
                            onDone={closeModal}
                        />,
                    )
                }
            >
                Opciones
            </Button>
        ) : null;

    return {
        options,
        summary: manifest ? summarizeOptions(manifest, preferences, deck) : '',
        ready,
        edit,
    };
}
