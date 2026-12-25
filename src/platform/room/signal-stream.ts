import { subscribeToRoom } from './signal-bus';
import { PING_MS, type SignalChannel } from './signals';

/** Reopening now and then sheds connections whose phone vanished without saying so. */
const LIFETIME_MS = 10 * 60_000;
/** Unread messages after which the reader is taken for gone. */
const MAX_BACKLOG = 100;

/**
 * One listener's Server-Sent Events stream: `ready`, then a line per change in `channels`, and a
 * `ping` every 15 s. Returns null when the room (or the process) has no place left.
 */
export const openSignalStream = ({
    namespace,
    code,
    channels,
    abort,
}: {
    namespace: string;
    code: number;
    channels: readonly SignalChannel[];
    abort: AbortSignal;
}): ReadableStream<Uint8Array> | null => {
    // Subscribed before `ready` is sent: the browser reads everything on `ready`, so whatever
    // changes from this line on either is in that read or arrives as a signal.
    const unsubscribe = subscribeToRoom(namespace, code, (signal) => {
        if (signal.type === 'closed') {
            write('closed', {});
            close();
        } else if (channels.includes(signal.type)) {
            write(signal.type, signal.type === 'state' ? { rev: signal.rev } : {});
        }
    });
    if (!unsubscribe) return null;

    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
    let open = true;

    const close = () => {
        if (!open) return;
        open = false;
        unsubscribe();
        clearInterval(ping);
        clearTimeout(lifetime);
        abort.removeEventListener('abort', close);
        try {
            controller?.close();
        } catch {
            /* the reader had already cancelled it */
        }
    };

    const write = (event: string, data: object) => {
        if (!open || !controller) return;
        try {
            controller.enqueue(
                encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
            );
        } catch {
            close();
            return;
        }
        if ((controller.desiredSize ?? 0) < -MAX_BACKLOG) close();
    };

    // A named event and not an SSE comment: comments never reach the browser's EventSource API.
    const ping = setInterval(() => write('ping', { now: Date.now() }), PING_MS);
    const lifetime = setTimeout(close, LIFETIME_MS);
    abort.addEventListener('abort', close, { once: true });

    return new ReadableStream<Uint8Array>({
        start(streamController) {
            controller = streamController;
            if (abort.aborted) close();
            else write('ready', { now: Date.now() });
        },
        cancel: close,
    });
};
