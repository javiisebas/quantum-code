'use client';

import { serverNow } from '@/platform/room/clock';
import { useEffect, useRef, useState } from 'react';

/**
 * Runs `onDue` once when `at` (in `serverNow()` time) arrives, also if that happened while the
 * device was asleep or the page was closed.
 */
export function useDeadline(at: number | null, onDue: () => void): void {
    const onDueRef = useRef(onDue);
    useEffect(() => {
        onDueRef.current = onDue;
    }, [onDue]);

    useEffect(() => {
        if (at === null) return;
        let timer: number | undefined;
        let done = false;
        const check = () => {
            window.clearTimeout(timer);
            if (done) return;
            const left = at - serverNow();
            if (left > 0) {
                timer = window.setTimeout(check, left);
                return;
            }
            done = true;
            onDueRef.current();
        };
        check();
        // A sleeping phone freezes the timer; coming back is what has to catch up.
        document.addEventListener('visibilitychange', check);
        window.addEventListener('pageshow', check);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', check);
            window.removeEventListener('pageshow', check);
        };
    }, [at]);
}

/**
 * Whether `ms` have gone by since `since`, a moment in `serverNow()` time. It never takes longer
 * than `ms` from now, however wrong this device's clock is.
 */
export function useElapsed(since: number, ms: number): boolean {
    const at = since + ms;
    const [reached, setReached] = useState<number | null>(() => (serverNow() >= at ? at : null));
    useEffect(() => {
        const wait = Math.min(ms, Math.max(0, at - serverNow()));
        const timer = window.setTimeout(() => setReached(at), wait);
        return () => window.clearTimeout(timer);
    }, [at, ms]);
    return reached === at;
}
