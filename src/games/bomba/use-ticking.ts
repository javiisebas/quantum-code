'use client';

import { feedback } from '@/platform/feedback';
import { serverNow } from '@/platform/room/clock';
import { useEffect } from 'react';

/**
 * Tic, tac, on whatever device has the bomb. The beats are counted from `since`, so the board and
 * the holder's phone tick together; on the phone, the «tac» also vibrates.
 */
export function useTicking(active: boolean, since: number, tempoMs: number): void {
    useEffect(() => {
        if (!active) return;
        let timer: number | undefined;
        const schedule = () => {
            const elapsed = Math.max(0, serverNow() - since);
            // From the middle of a beat on, aim for the one after: timers may fire a hair early.
            const beat = Math.floor(elapsed / tempoMs + 0.5) + 1;
            timer = window.setTimeout(
                () => {
                    feedback(beat % 2 === 0 ? 'tap' : 'tick');
                    schedule();
                },
                beat * tempoMs - elapsed,
            );
        };
        schedule();
        return () => window.clearTimeout(timer);
    }, [active, since, tempoMs]);
}
