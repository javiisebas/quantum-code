// Same reason as in `../route.test.ts`: both sides must use the in-memory backend.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.UPSTASH_REDIS_KV_REST_API_URL;
delete process.env.UPSTASH_REDIS_KV_REST_API_TOKEN;

import { LIVE_ROOM_PAYLOAD } from '@/games/_shared/live/live-session';
import { emitRoomEvent } from '@/platform/events/webhooks';
import { writeRoomIfAbsent } from '@/platform/room/room-store';
import { HOST_TOKEN_HEADER } from '@/platform/room/tokens';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE } from '../route';
import { POST } from './route';

vi.mock('@/platform/events/webhooks', () => ({ emitRoomEvent: vi.fn(async () => {}) }));

/** `after()` throws outside a request, so run its work on the spot. */
vi.mock('next/server', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: (task: () => unknown) => void task(),
}));

const GAME = 'bomba';
const ctx = (game: string) => ({ params: Promise.resolve({ game }) });

const openRoom = async (code: number): Promise<string> => {
    const { hostToken } = await writeRoomIfAbsent(GAME, code, LIVE_ROOM_PAYLOAD);
    if (!hostToken) throw new Error(`Room ${code} already existed`);
    return hostToken;
};

const post = (body: unknown, hostToken?: string, game = GAME) =>
    POST(
        new Request(`http://test/api/room/${game}/event`, {
            method: 'POST',
            headers: hostToken ? { [HOST_TOKEN_HEADER]: hostToken } : {},
            body: JSON.stringify(body),
        }),
        ctx(game),
    );

beforeEach(() => vi.mocked(emitRoomEvent).mockClear());

describe('POST /api/room/[game]/event', () => {
    it('announces a started game for the host', async () => {
        const token = await openRoom(410001);
        const res = await post({ code: 410001, type: 'game.started', meta: { players: 4 } }, token);
        expect(res.status).toBe(202);
        expect(emitRoomEvent).toHaveBeenCalledExactlyOnceWith({
            type: 'game.started',
            game: GAME,
            code: 410001,
            meta: { players: 4 },
        });
    });

    it('401s without the host token, or with a wrong one', async () => {
        await openRoom(410002);
        const body = { code: 410002, type: 'game.ended' };
        expect((await post(body)).status).toBe(401);
        expect((await post(body, 'not-the-token')).status).toBe(401);
        expect(emitRoomEvent).not.toHaveBeenCalled();
    });

    it.each([
        ['an event only the server may emit', { type: 'room.closed' }],
        ['an unknown event', { type: 'game.paused' }],
        ['text in meta', { type: 'game.ended', meta: { winner: 'Lola' } }],
        ['a null meta', { type: 'game.ended', meta: null }],
        ['a bad code', { type: 'game.ended', code: 12 }],
    ])('400s %s', async (_, body) => {
        expect((await post({ code: 410003, ...body }, 'any')).status).toBe(400);
        expect(emitRoomEvent).not.toHaveBeenCalled();
    });

    it('404s an unknown game', async () => {
        const res = await post({ code: 410004, type: 'game.ended' }, 'any', 'nope');
        expect(res.status).toBe(404);
    });
});

describe('DELETE /api/room/[game]', () => {
    it('announces that the room closed, not that a game ended', async () => {
        const token = await openRoom(410005);
        const res = await DELETE(
            new Request(`http://test/api/room/${GAME}?code=410005`, {
                method: 'DELETE',
                headers: { [HOST_TOKEN_HEADER]: token },
            }),
            ctx(GAME),
        );
        expect(res.status).toBe(200);
        expect(emitRoomEvent).toHaveBeenCalledExactlyOnceWith({
            type: 'room.closed',
            game: GAME,
            code: 410005,
        });
    });
});
