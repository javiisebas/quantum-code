'use client';

import { serverNow } from '@/platform/room/clock';
import { useEffect, useState } from 'react';

/** Whether `endsAt` (in `serverNow()` time) has gone by. Always false with no limit. */
export function useTimeUp(endsAt: number | null): boolean {
    const [over, setOver] = useState<number | null>(null);
    useEffect(() => {
        if (endsAt === null) return;
        const timer = window.setTimeout(() => setOver(endsAt), Math.max(0, endsAt - serverNow()));
        return () => window.clearTimeout(timer);
    }, [endsAt]);
    return endsAt !== null && over === endsAt;
}
