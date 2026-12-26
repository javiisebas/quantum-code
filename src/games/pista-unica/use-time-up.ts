'use client';

import { serverNow } from '@/platform/room/clock';
import { useEffect, useState } from 'react';

/** Whether `endsAt` (in `serverNow()` time) went by `graceMs` ago. Always false with no limit. */
export function useTimeUp(endsAt: number | null, graceMs: number): boolean {
    const [over, setOver] = useState<number | null>(null);
    useEffect(() => {
        if (endsAt === null) return;
        const timer = window.setTimeout(
            () => setOver(endsAt),
            Math.max(0, endsAt + graceMs - serverNow()),
        );
        return () => window.clearTimeout(timer);
    }, [endsAt, graceMs]);
    return endsAt !== null && over === endsAt;
}
