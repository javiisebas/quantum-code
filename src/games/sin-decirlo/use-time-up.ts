'use client';

import { serverNow } from '@/platform/room/clock';
import { useEffect, useState } from 'react';

/** Whether `endsAt` (in `serverNow()` time) has gone by. Always false while there is no limit. */
export function useTimeUp(endsAt: number | null): boolean {
    const [over, setOver] = useState<number | null>(null);
    useEffect(() => {
        if (endsAt === null) return;
        let timer: number | undefined;
        const check = () => {
            window.clearTimeout(timer);
            const left = endsAt - serverNow();
            if (left <= 0) setOver(endsAt);
            else timer = window.setTimeout(check, left);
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
    }, [endsAt]);
    return endsAt !== null && over === endsAt;
}
