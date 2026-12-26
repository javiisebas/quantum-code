'use client';

import { serverNow } from '@/platform/room/clock';
import { useLayoutEffect, useState } from 'react';

/**
 * How many of these moments (ascending, in `serverNow()` time) have gone by. It wakes up for each
 * one, and catches up at once after a reload or when a sleeping phone comes back.
 */
export function usePassed(moments: readonly number[]): number {
    const key = moments.join();
    const [seen, setSeen] = useState({ key: '', count: 0 });

    // Before painting: a screen that arrives late must not flash the beginning.
    useLayoutEffect(() => {
        if (key === '') return;
        const times = key.split(',').map(Number);
        let timer: number | undefined;
        const check = () => {
            window.clearTimeout(timer);
            const now = serverNow();
            const count = times.filter((time) => time <= now).length;
            // The clock may be corrected backwards; what has been seen stays seen.
            setSeen((last) => (last.key === key && last.count >= count ? last : { key, count }));
            if (count < times.length) {
                timer = window.setTimeout(check, Math.max(20, times[count] - now));
            }
        };
        check();
        document.addEventListener('visibilitychange', check);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', check);
        };
    }, [key]);

    return seen.key === key ? seen.count : 0;
}
