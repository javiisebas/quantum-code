'use client';

import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { useState } from 'react';

const STORAGE_KEY = 'quantum:spyfall-crossed';

const readCrossed = (hand: string): string[] => {
    const stored = LocalStorageHelper.getLocalStorageItem<unknown>(STORAGE_KEY);
    if (typeof stored !== 'object' || stored === null) return [];
    if (!('hand' in stored) || stored.hand !== hand) return [];
    if (!('places' in stored) || !Array.isArray(stored.places)) return [];
    return stored.places.filter((place): place is string => typeof place === 'string');
};

/**
 * The places this player has ruled out in this hand. They never leave the phone, but they do
 * survive a reload. Mount it under a `key` of the hand.
 */
export function useCrossedOut(hand: string): [string[], (place: string) => void] {
    const [crossed, setCrossed] = useState<string[]>(() => readCrossed(hand));
    const toggle = (place: string) => {
        const places = crossed.includes(place)
            ? crossed.filter((other) => other !== place)
            : [...crossed, place];
        setCrossed(places);
        LocalStorageHelper.setLocalStorageItem(STORAGE_KEY, { hand, places });
    };
    return [crossed, toggle];
}
