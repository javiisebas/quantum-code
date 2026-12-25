/**
 * Keeps one thing read from the server fresh: a slow or a fast poll, plus `request()` whenever
 * something hints that it changed.
 *
 * One read in flight at most. A request made meanwhile leaves exactly one more read waiting, so a
 * burst of signals costs two reads and still ends with the newest value.
 */
export interface Refresher {
    request: () => void;
    stop: () => void;
}

const MIN_GAP_MS = 300;
const CALM_POLL_MS = 5_000;
/** A request caught by a change of network may never answer, and would block the ones behind it. */
const TIMEOUT_MS = 8_000;

export const createRefresher = ({
    read,
    intervalMs,
    isCalm,
}: {
    /** Rejects when the read failed, so it is tried again soon. */
    read: (signal: AbortSignal) => Promise<void>;
    /** Poll period while nobody warns of the changes. */
    intervalMs: number;
    /** Whether changes are being announced, which leaves the poll as a mere safety net. */
    isCalm: () => boolean;
}): Refresher => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: AbortController | null = null;
    let pending = false;
    let stopped = false;
    let startedAt = -Infinity;

    const runAfterGap = (gap: number) => {
        clearTimeout(timer);
        // Capped at `gap` so that a device clock set back does not postpone the read for hours.
        const wait = Math.min(gap, Math.max(0, startedAt + gap - Date.now()));
        timer = setTimeout(() => void run(), wait);
    };

    const run = async () => {
        const controller = new AbortController();
        const deadline = setTimeout(() => controller.abort(), TIMEOUT_MS);
        current = controller;
        pending = false;
        startedAt = Date.now();
        let failed = false;
        try {
            await read(controller.signal);
        } catch {
            failed = true;
        } finally {
            clearTimeout(deadline);
            current = null;
        }
        if (stopped) return;
        if (pending) runAfterGap(MIN_GAP_MS);
        else runAfterGap(failed || !isCalm() ? intervalMs : Math.max(intervalMs, CALM_POLL_MS));
    };

    return {
        request: () => {
            if (stopped) return;
            if (current) pending = true;
            else runAfterGap(MIN_GAP_MS);
        },
        stop: () => {
            stopped = true;
            clearTimeout(timer);
            current?.abort();
        },
    };
};
