import { RoomRejectedError } from './live-client';

/**
 * Delivers the NEWEST value of something that keeps changing: a published state, a needle being
 * dragged.
 *
 * One request in flight at a time, so an older value can never land after a newer one. Whatever
 * is pushed meanwhile replaces what was waiting. A dropped request is retried until it gets
 * through, because nothing else would send it again: the next change may be waiting for someone
 * who has not seen this one. Only an explicit rejection by the server ends a job.
 */
export interface LatestSender<T> {
    push: (value: T) => void;
    /** Forget what has not landed yet: it is no longer true. */
    clear: () => void;
    start: () => void;
    stop: () => void;
}

const MAX_RETRY_MS = 5_000;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const createLatestSender = <T>(
    send: (value: T) => Promise<void>,
    {
        gapMs = 0,
        retryMs = 500,
        onFailing,
    }: {
        /** Breathing room after each success, for values that change many times a second. */
        gapMs?: number;
        /** First wait after a failure; it doubles up to 5 s. */
        retryMs?: number;
        /** Hears `true` on the first failure and `false` once a value gets through again. */
        onFailing?: (failing: boolean) => void;
    } = {},
): LatestSender<T> => {
    let waiting: { value: T } | null = null;
    let sending = false;
    let edition = 0;
    let stopped = false;
    let failing = false;

    const report = (next: boolean) => {
        if (failing === next) return;
        failing = next;
        if (!stopped) onFailing?.(next);
    };

    const drain = async () => {
        if (sending) return;
        sending = true;
        let wait = retryMs;
        while (waiting && !stopped) {
            const job: { value: T } = waiting;
            waiting = null;
            const current = edition;
            try {
                await send(job.value);
                report(false);
                wait = retryMs;
                if (gapMs > 0) await pause(gapMs);
            } catch (error: unknown) {
                report(true);
                if (error instanceof RoomRejectedError) continue;
                if (current === edition) waiting ??= job;
                await pause(wait);
                wait = Math.min(wait * 2, MAX_RETRY_MS);
            }
        }
        sending = false;
    };

    return {
        push: (value) => {
            waiting = { value };
            void drain();
        },
        clear: () => {
            waiting = null;
            edition += 1;
        },
        // React's StrictMode mounts, unmounts and mounts again: what was waiting must survive it.
        start: () => {
            stopped = false;
            void drain();
        },
        stop: () => {
            stopped = true;
        },
    };
};
