import { serverClock } from './clock';
import type { SignalSource, SourceHandlers } from './signal-connection';
import type { SignalChannel } from './signals';

const numberIn = (raw: unknown, field: string): number => {
    try {
        const data = JSON.parse(String(raw)) as Record<string, unknown> | null;
        const value = data?.[field];
        return typeof value === 'number' ? value : NaN;
    } catch {
        return NaN;
    }
};

/** Open the signal channel with the browser's `EventSource`, or null where there is none. */
export const openEventSource = (
    game: string,
    code: number,
    channels: readonly SignalChannel[],
    handlers: SourceHandlers,
): SignalSource | null => {
    if (typeof EventSource === 'undefined') return null;

    const sentAt = Date.now();
    const source = new EventSource(
        `/api/room/${encodeURIComponent(game)}/signals?code=${code}&channels=${channels.join(',')}`,
    );
    source.addEventListener('ready', (event) => {
        serverClock.observe(numberIn(event.data, 'now'), sentAt);
        handlers.onReady();
    });
    source.addEventListener('ping', (event) => {
        serverClock.observeOneWay(numberIn(event.data, 'now'));
        handlers.onPing();
    });
    source.addEventListener('state', (event) =>
        handlers.onSignal({ type: 'state', rev: numberIn(event.data, 'rev') }),
    );
    for (const type of ['inputs', 'private', 'presence', 'closed'] as const) {
        source.addEventListener(type, () => handlers.onSignal({ type }));
    }
    // It retries by itself after a cut but gives up for good after a non-200, so retrying is the
    // connection's job in both cases.
    source.onerror = () => handlers.onError();

    return { close: () => source.close() };
};
