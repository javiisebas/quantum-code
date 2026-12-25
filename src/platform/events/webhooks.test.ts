import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signBody } from './webhook-format';
import { emitRoomEvent } from './webhooks';

const URL_A = 'https://a.test/very-secret-path';
const URL_B = 'https://b.test/other-secret-path';
const SECRET = 'signing-secret';

const fetchMock = vi.fn<typeof fetch>();
const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

const reply = (status: number, headers?: Record<string, string>) =>
    new Response(null, { status, headers });

/** Emit and let every retry wait elapse. */
const emit = async () => {
    const sent = emitRoomEvent({ type: 'game.ended', game: 'bomba', code: 123456 });
    await vi.runAllTimersAsync();
    await sent;
};

const callTo = (index: number) => {
    const [url, init] = fetchMock.mock.calls[index];
    return { url: String(url), headers: new Headers(init?.headers), body: String(init?.body) };
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('QUANTUM_WEBHOOK_URL', URL_A);
    vi.stubEnv('QUANTUM_WEBHOOK_SECRET', SECRET);
    fetchMock.mockReset().mockImplementation(async () => reply(204));
    warn.mockClear();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe('emitRoomEvent', () => {
    it('does nothing without an address', async () => {
        vi.stubEnv('QUANTUM_WEBHOOK_URL', '');
        await emit();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('signs exactly the body it sends', async () => {
        await emit();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const { url, headers, body } = callTo(0);
        expect(url).toBe(URL_A);
        expect(headers.get('x-quantum-event')).toBe('game.ended');
        const timestamp = headers.get('x-quantum-timestamp') ?? '';
        expect(timestamp).toMatch(/^\d{10}$/);
        expect(headers.get('x-quantum-signature')).toBe(signBody(SECRET, timestamp, body));
        expect(JSON.parse(body)).toMatchObject({
            id: headers.get('x-quantum-delivery'),
            type: 'game.ended',
            game: 'bomba',
            code: 123456,
        });
    });

    it('sends no signature when there is no secret', async () => {
        vi.stubEnv('QUANTUM_WEBHOOK_SECRET', '');
        await emit();
        expect(callTo(0).headers.has('x-quantum-signature')).toBe(false);
    });

    it('retries the same delivery until it lands', async () => {
        fetchMock
            .mockRejectedValueOnce(new Error('connect ECONNREFUSED a.test'))
            .mockResolvedValueOnce(reply(503));
        await emit();
        expect(fetchMock).toHaveBeenCalledTimes(3);
        const ids = [0, 1, 2].map((index) => callTo(index).headers.get('x-quantum-delivery'));
        expect(new Set(ids).size).toBe(1);
        expect(warn).not.toHaveBeenCalled();
    });

    it('waits as long as a rate limit asks, up to a cap', async () => {
        fetchMock.mockResolvedValueOnce(reply(429, { 'retry-after': '4' }));
        const sent = emitRoomEvent({ type: 'game.ended', game: 'bomba', code: 123456 });
        await vi.advanceTimersByTimeAsync(3_900);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(200);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        await sent;
    });

    it.each([400, 404, 302])('does not insist after a final answer (%i)', async (status) => {
        fetchMock.mockImplementation(async () => reply(status));
        await emit();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('gives up after three attempts, without logging the address or the secret', async () => {
        fetchMock.mockRejectedValue(new Error('getaddrinfo ENOTFOUND a.test'));
        await emit();
        expect(fetchMock).toHaveBeenCalledTimes(3);
        expect(warn).toHaveBeenCalledTimes(1);
        const logged = JSON.stringify(warn.mock.calls);
        expect(logged).not.toContain('a.test');
        expect(logged).not.toContain('secret');
    });

    it('delivers to every address, and one that fails does not stop the rest', async () => {
        vi.stubEnv('QUANTUM_WEBHOOK_URL', `${URL_A},${URL_B}`);
        fetchMock.mockImplementation(async (url) => reply(String(url) === URL_A ? 404 : 204));
        await emit();
        expect(fetchMock.mock.calls.map(([url]) => String(url)).sort()).toEqual([URL_A, URL_B]);
    });
});
