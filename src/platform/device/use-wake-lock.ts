'use client';

import { useEffect } from 'react';

/**
 * Keep the screen on while `active`: a phone waiting for its turn, or a laptop acting as the TV,
 * must not go dark mid-round. The browser drops the lock whenever the tab is hidden, so it is
 * asked for again on the way back. Where it isn't supported, nothing happens.
 */
export function useWakeLock(active: boolean): void {
    useEffect(() => {
        if (!active || !('wakeLock' in navigator)) return;

        let lock: WakeLockSentinel | null = null;
        let requesting = false;
        let done = false;

        const request = async () => {
            if (requesting || document.visibilityState !== 'visible') return;
            if (lock && !lock.released) return;
            requesting = true;
            try {
                const granted = await navigator.wakeLock.request('screen');
                if (done) await granted.release();
                else lock = granted;
            } catch {
                /* low battery or no permission: the screen just behaves as usual */
            } finally {
                requesting = false;
            }
        };
        const onVisible = () => void request();

        void request();
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            done = true;
            document.removeEventListener('visibilitychange', onVisible);
            void lock?.release().catch(() => {});
        };
    }, [active]);
}
