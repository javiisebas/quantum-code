import { describe, expect, it } from 'vitest';

// CI injects placeholder Upstash creds; the stores must resolve their in-memory backend here.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.UPSTASH_REDIS_KV_REST_API_URL;
delete process.env.UPSTASH_REDIS_KV_REST_API_TOKEN;

import { putPrivate, writeState } from '@/platform/room/live-store';
import { writeRoomIfAbsent } from '@/platform/room/room-store';
import { GET } from './route';

const GAME = 'sintonia';

const listen = (game: string, query: string, signal?: AbortSignal) =>
    GET(new Request(`http://test/api/room/${game}/signals?${query}`, { signal }), {
        params: Promise.resolve({ game }),
    });

describe('GET /api/room/[game]/signals', () => {
    it('refuses an unknown game, a bad request and a room that does not exist', async () => {
        expect((await listen('nope', 'code=400001&channels=state')).status).toBe(404);
        expect((await listen(GAME, 'code=12&channels=state')).status).toBe(400);
        expect((await listen(GAME, 'code=400001')).status).toBe(400);
        expect((await listen(GAME, 'code=400001&channels=state,secrets')).status).toBe(400);
        expect((await listen(GAME, 'code=400001&channels=state')).status).toBe(404);
    });

    it('streams what changes, unbuffered, without the seat or the value', async () => {
        await writeRoomIfAbsent(GAME, 400002, {});
        const abort = new AbortController();
        const res = await listen(GAME, 'code=400002&channels=state,private', abort.signal);
        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toContain('text/event-stream');
        expect(res.headers.get('Cache-Control')).toBe('no-cache, no-transform');
        expect(res.headers.get('X-Accel-Buffering')).toBe('no');

        await writeState(GAME, 400002, { rev: 4, state: {} });
        await putPrivate(GAME, 400002, 1, 3, { target: 73 });
        abort.abort();
        const text = await res.text();
        expect(text).toMatch(/^event: ready\n/);
        expect(text).toContain('event: state\ndata: {"rev":4}\n\n');
        expect(text).toContain('event: private\ndata: {}\n\n');
    });

    it('turns away the listener that does not fit', async () => {
        await writeRoomIfAbsent(GAME, 400003, {});
        const abort = new AbortController();
        const query = 'code=400003&channels=state';
        for (let i = 0; i < 40; i += 1) {
            expect((await listen(GAME, query, abort.signal)).status).toBe(200);
        }
        expect((await listen(GAME, query)).status).toBe(503);
        abort.abort();
        const res = await listen(GAME, query);
        expect(res.status).toBe(200);
        await res.body?.cancel();
    });
});
