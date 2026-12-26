'use client';

import { serverNow } from '@/platform/room/clock';
import { useEffect, useState } from 'react';

/** Later than this, the device was asleep or reloading when the time ran out. */
const LATE_MS = 1_500;

/**
 * Whether `endsAt` (in `serverNow()` time) has gone by. Always false with no limit.
 *
 * `catchUpMs` is for the host: a device that comes back when the time is already over waits that
 * long before saying so, because the answers sent meanwhile are still on their way to it.
 */
export function useTimeUp(endsAt: number | null, catchUpMs = 0): boolean {
    const [over, setOver] = useState<number | null>(null);
    useEffect(() => {
        if (endsAt === null) return;
        let timer: number | undefined;
        let caughtUpAt: number | null = null;
        const check = () => {
            window.clearTimeout(timer);
            const now = serverNow();
            if (now < endsAt) {
                timer = window.setTimeout(check, endsAt - now);
                return;
            }
            if (catchUpMs > 0 && now - endsAt > LATE_MS) caughtUpAt ??= now + catchUpMs;
            if (caughtUpAt !== null && now < caughtUpAt) {
                timer = window.setTimeout(check, caughtUpAt - now);
                return;
            }
            setOver(endsAt);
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
    }, [endsAt, catchUpMs]);
    return endsAt !== null && over === endsAt;
}
