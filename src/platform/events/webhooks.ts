import { randomUUID } from 'node:crypto';
import type { RoomEvent } from './room-event';
import { parseTargets, signBody, webhookBody, webhookKind } from './webhook-format';

/**
 * Outbound webhooks for room events: every address in `QUANTUM_WEBHOOK_URL` gets a signed POST.
 * A no-op when none is configured, so it is safe to call unconditionally. Always call it inside
 * `after()`: with retries a delivery can outlive the response by several seconds.
 *
 * The address IS a credential (Discord and Slack put the token in the path), so nothing here ever
 * logs it, nor the error of a failed fetch, whose cause names the host. See docs/webhooks.md.
 */
const TIMEOUT_MS = 5_000;
/** Waits between attempts, so there is always one attempt more than there are waits. */
const BACKOFF_MS = [1_000, 3_000];
const MAX_RETRY_AFTER_MS = 10_000;

type Attempt =
    | { outcome: 'delivered' }
    | { outcome: 'failed'; reason: string; retry: boolean; retryAfterMs: number };

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const retryAfterMs = (response: Response): number => {
    const seconds = Number(response.headers.get('retry-after'));
    return Number.isFinite(seconds) ? Math.min(seconds * 1000, MAX_RETRY_AFTER_MS) : 0;
};

const attemptDelivery = async (url: URL, init: RequestInit): Promise<Attempt> => {
    try {
        const response = await fetch(url, {
            ...init,
            // Following a redirect would turn the POST into a GET and look like a success.
            redirect: 'manual',
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        // Frees the connection; whether that works says nothing about the delivery.
        response.body?.cancel().catch(() => {});
        if (response.ok) return { outcome: 'delivered' };
        const { status } = response;
        return {
            outcome: 'failed',
            reason: `HTTP ${status}`,
            retry: status === 408 || status === 429 || status >= 500,
            retryAfterMs: retryAfterMs(response),
        };
    } catch {
        return { outcome: 'failed', reason: 'no response', retry: true, retryAfterMs: 0 };
    }
};

const deliver = async (url: URL, position: number, event: RoomEvent): Promise<void> => {
    const kind = webhookKind(url);
    const body = webhookBody(kind, event);
    const timestamp = String(Math.floor(event.at / 1000));
    const secret = process.env.QUANTUM_WEBHOOK_SECRET;
    const init: RequestInit = {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'quantum-arcade-webhooks',
            'X-Quantum-Event': event.type,
            'X-Quantum-Delivery': event.id,
            'X-Quantum-Timestamp': timestamp,
            ...(secret ? { 'X-Quantum-Signature': signBody(secret, timestamp, body) } : {}),
        },
        body,
    };

    for (let attempt = 0; ; attempt += 1) {
        const result = await attemptDelivery(url, init);
        if (result.outcome === 'delivered') return;
        if (!result.retry || attempt >= BACKOFF_MS.length) {
            console.warn(
                `Webhook ${position + 1} (${kind}) dropped ${event.type} ${event.id} after ${attempt + 1} attempt(s): ${result.reason}`,
            );
            return;
        }
        await wait(Math.max(BACKOFF_MS[attempt], result.retryAfterMs));
    }
};

/** Send a room event to every configured webhook. Never rejects. */
export const emitRoomEvent = async (event: Omit<RoomEvent, 'id' | 'at'>): Promise<void> => {
    const { targets, invalid } = parseTargets(process.env.QUANTUM_WEBHOOK_URL);
    if (invalid > 0) {
        console.warn(`QUANTUM_WEBHOOK_URL: ${invalid} invalid address(es) ignored`);
    }
    if (targets.length === 0) return;

    const full: RoomEvent = { ...event, id: randomUUID(), at: Date.now() };
    await Promise.all(targets.map((url, position) => deliver(url, position, full)));
};
