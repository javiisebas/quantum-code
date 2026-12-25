import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { useSyncExternalStore } from 'react';

/** Whether this device is muted. It covers sound and vibration, and survives a reload. */
const MUTED_KEY = 'quantum:muted';

let muted: boolean | null = null;
const listeners = new Set<() => void>();

export const isMuted = (): boolean => {
    if (typeof window === 'undefined') return false;
    muted ??= LocalStorageHelper.getLocalStorageItem<unknown>(MUTED_KEY) === true;
    return muted;
};

export const setMuted = (next: boolean): void => {
    muted = next;
    LocalStorageHelper.setLocalStorageItem(MUTED_KEY, next);
    listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const useMuted = (): boolean => useSyncExternalStore(subscribe, isMuted, () => false);
