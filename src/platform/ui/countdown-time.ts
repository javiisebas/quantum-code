/** From here on the countdown changes tone. */
export const URGENT_SECONDS = 5;

/** Whole seconds to show: the last one stays on screen until the time is really over. */
export const secondsLeft = (endsAt: number, now: number): number =>
    Math.max(0, Math.ceil((endsAt - now) / 1000));

/** Milliseconds until `secondsLeft` changes. */
export const msToNextSecond = (endsAt: number, now: number): number => {
    const left = endsAt - now;
    return left <= 0 ? 0 : Math.ceil(left - (secondsLeft(endsAt, now) - 1) * 1000);
};

/** `45` under a minute, `1:05` above it. */
export const formatClock = (seconds: number): string =>
    seconds < 60
        ? String(seconds)
        : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`;

/** The same time, as a sentence for a screen reader. */
export const spokenTime = (seconds: number): string => {
    if (seconds <= 0) return 'Se acabó el tiempo';
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    const parts = [
        minutes > 0 ? plural(minutes, 'minuto') : null,
        rest > 0 ? plural(rest, 'segundo') : null,
    ].filter((part) => part !== null);
    const singular = minutes === 1 || (minutes === 0 && rest === 1);
    return `${singular ? 'Queda' : 'Quedan'} ${parts.join(' y ')}`;
};
