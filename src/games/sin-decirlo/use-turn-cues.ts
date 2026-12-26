'use client';

import { feedback, type FeedbackCue } from '@/platform/feedback';
import { serverNow } from '@/platform/room/clock';
import { useEffect, useRef } from 'react';

const LAST_SECONDS = [5, 4, 3, 2, 1];

/** A tick for each of the last five seconds and the horn at the end. Null = silent device. */
export function useClockCues(endsAt: number | null): void {
    useEffect(() => {
        if (endsAt === null) return;
        const left = endsAt - serverNow();
        const timers = [
            ...LAST_SECONDS.map((second) => ({ in: left - second * 1_000, cue: 'tick' as const })),
            { in: left, cue: 'boom' as const },
        ]
            .filter((moment) => moment.in > 0)
            .map((moment) => window.setTimeout(() => feedback(moment.cue), moment.in));
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, [endsAt]);
}

/** Plays `cue` when `count` goes up: neither on arrival after a reload nor when it is undone. */
export function useCueOnIncrease(count: number, cue: FeedbackCue): void {
    const previous = useRef(count);
    useEffect(() => {
        if (count > previous.current) feedback(cue);
        previous.current = count;
    }, [count, cue]);
}
