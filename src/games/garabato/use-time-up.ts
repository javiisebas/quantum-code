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
        let caughtUp = catchUpMs === 0;
        const check = () => {
            window.clearTimeout(timer);
            const left = endsAt - serverNow();
            if (left > 0) {
                timer = window.setTimeout(check, left);
            } else if (!caughtUp && left < -LATE_MS) {
                caughtUp = true;
                timer = window.setTimeout(() => setOver(endsAt), catchUpMs);
            } else {
                setOver(endsAt);
            }
        };
        check();
        return () => window.clearTimeout(timer);
    }, [endsAt, catchUpMs]);
    return endsAt !== null && over === endsAt;
}
