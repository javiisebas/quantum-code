'use client';

import { serverNow } from '@/platform/room/clock';
import { Chip } from '@/platform/ui/Chip';
import {
    formatClock,
    msToNextSecond,
    secondsLeft,
    spokenTime,
    URGENT_SECONDS,
} from '@/platform/ui/countdown-time';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

/** The second a screen reader is told about on its own; the rest is there for whoever asks. */
const ANNOUNCE_AT = 10;

/** The ring empties towards the NEXT second while the current one is on show, so it never jumps. */
const Ring = ({ fraction, className }: { fraction: number; className: string }) => (
    <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className={ClassnameHelper.join('-rotate-90', className)}
    >
        <circle cx="50" cy="50" r="45" fill="none" strokeWidth="8" className="stroke-white/10" />
        <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke="currentColor"
            strokeWidth="8"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - fraction}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
    </svg>
);

export interface CountdownProps {
    /** When it ends, in `serverNow()` time. `null` = not running: the full time, still. */
    endsAt: number | null;
    totalMs: number;
    /** `sm` = a chip for a header or a phone. `lg` = the ring the whole room watches. */
    size?: 'sm' | 'lg';
    /** Called once per `endsAt`, also when that moment passed while the tab was asleep. */
    onDone?: () => void;
}

/** The arcade's one countdown. Renders nothing when there is no limit (`null` and `totalMs` 0). */
export function Countdown({ endsAt, totalMs, size = 'sm', onDone }: CountdownProps) {
    const [now, setNow] = useState(serverNow);
    const doneFor = useRef<number | null>(null);
    const onDoneRef = useRef(onDone);

    useEffect(() => {
        onDoneRef.current = onDone;
    }, [onDone]);

    useEffect(() => {
        if (endsAt === null) return;
        let timer: number | undefined;
        const tick = () => {
            window.clearTimeout(timer);
            const current = serverNow();
            setNow(current);
            if (current < endsAt) {
                timer = window.setTimeout(tick, msToNextSecond(endsAt, current));
                return;
            }
            if (doneFor.current === endsAt) return;
            doneFor.current = endsAt;
            onDoneRef.current?.();
        };
        tick();
        // A sleeping phone freezes the timer; coming back is what has to catch up.
        document.addEventListener('visibilitychange', tick);
        window.addEventListener('pageshow', tick);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', tick);
            window.removeEventListener('pageshow', tick);
        };
    }, [endsAt]);

    if (endsAt === null && totalMs <= 0) return null;

    const totalSeconds = Math.ceil(totalMs / 1000);
    const running = endsAt !== null;
    // `now` is stale for one frame when a new countdown starts, hence the cap.
    const seconds = running ? Math.min(totalSeconds, secondsLeft(endsAt, now)) : totalSeconds;
    const urgent = running && seconds <= URGENT_SECONDS;
    const fraction =
        running && totalMs > 0 ? Math.min(1, (Math.max(0, seconds - 1) * 1000) / totalMs) : 1;

    const digits = (
        <motion.span
            key={urgent ? seconds : 'calm'}
            aria-hidden="true"
            initial={urgent ? { scale: 1.25 } : false}
            animate={{ scale: 1 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="font-mono font-bold tabular-nums"
        >
            {formatClock(seconds)}
        </motion.span>
    );

    return (
        <div className="relative inline-flex shrink-0">
            <div role="timer" aria-label={spokenTime(seconds)} className="inline-flex">
                {size === 'sm' ? (
                    <Chip
                        className={ClassnameHelper.join(
                            'text-sm transition-colors lg:text-base',
                            urgent ? 'bg-rose-500/15 text-rose-300 ring-rose-400/40' : 'text-white',
                        )}
                    >
                        <Ring key={endsAt} fraction={fraction} className="size-4" />
                        {digits}
                    </Chip>
                ) : (
                    <div
                        className={ClassnameHelper.join(
                            'relative flex size-28 items-center justify-center text-4xl transition-colors',
                            'lg:size-36 lg:text-5xl short:size-20 short:text-2xl',
                            urgent ? 'text-rose-400' : 'text-white',
                        )}
                    >
                        <Ring
                            key={endsAt}
                            fraction={fraction}
                            className="absolute inset-0 size-full"
                        />
                        {digits}
                    </div>
                )}
            </div>
            <span role="status" className="sr-only">
                {running && (seconds === ANNOUNCE_AT || seconds === 0) ? spokenTime(seconds) : ''}
            </span>
        </div>
    );
}
