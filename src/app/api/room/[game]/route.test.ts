// CI injects PLACEHOLDER Upstash creds so the app can build a Redis client. These route
// handlers share the room-store singleton with the test, so strip any creds BEFORE the store
// resolves its (lazily cached) backend on first use — then both sides use the in-memory backend.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.UPSTASH_REDIS_KV_REST_API_URL;
delete process.env.UPSTASH_REDIS_KV_REST_API_TOKEN;

import { describe, expect, it, vi } from 'vitest';
import { gameManifests } from '@/games/registry';
import { claimSeat, readRoom, reserveCode, writeRoomIfAbsent } from '@/platform/room/room-store';
import { HOST_TOKEN_HEADER, MAX_SEAT, SEAT_TOKEN_HEADER } from '@/platform/room/tokens';
import { DELETE, GET, POST } from './route';
import { GET as GET_PRIVATE, PUT as PUT_PRIVATE } from './private/route';
import { POST as CLAIM_SEAT } from './seat/route';

/**
 * The routes schedule their lifecycle webhooks with Next's `after()`, which THROWS when called
 * outside a request scope — and calling a handler directly, as these tests do, has no such scope.
 * Stubbing it to a no-op is what lets us exercise the paths that emit an event (a create, a
 * delete) at all; the webhook seam itself is not what is under test here.
 */
vi.mock('next/server', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/server')>()),
    after: () => {},
}));

/**
 * HTTP-boundary security tests for the generic room endpoint — the layer an attacker actually
 * reaches. The store's capability primitives are unit-tested in
 * `platform/room/room-store.test.ts`; here we pin the ROUTE's
 * own guarantees on top of them:
 *
 *   1. the room payload, which anyone with the code can read, never holds a secret;
 *   2. a seat's private slice is written only by the host and read only with that seat's token;
 *   3. one code names one room across the arcade — resuming a code another game owns is refused;
 *   4. DELETE is host-authoritative — it was the lone unauthenticated mutation, and it both wipes
 *      the room and frees its code;
 *   5. a seat can only be claimed in a room that exists.
 *
 * Rooms are seeded through the STORE directly rather than via POST, so each test starts from an
 * exactly-known room without depending on the create path it isn't testing.
 */

const ctx = (game: string) => ({ params: Promise.resolve({ game }) });

const postJson = (game: string, body: unknown) =>
    POST(
        new Request(`http://test/api/room/${game}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }),
        ctx(game),
    );

const getRoom = (game: string, code: number) =>
    GET(new Request(`http://test/api/room/${game}?code=${code}`), ctx(game));

const putPrivate = (game: string, code: number, seat: number, value: unknown, token?: string) =>
    PUT_PRIVATE(
        new Request(`http://test/api/room/${game}/private`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { [HOST_TOKEN_HEADER]: token } : {}),
            },
            body: JSON.stringify({ code, round: 1, seat, value }),
        }),
        ctx(game),
    );

const getPrivate = (game: string, code: number, seat: number, token?: string) =>
    GET_PRIVATE(
        new Request(
            `http://test/api/room/${game}/private?code=${code}&round=1&seat=${seat}`,
            token ? { headers: { [SEAT_TOKEN_HEADER]: token } } : undefined,
        ),
        ctx(game),
    );

const deleteRoom = (game: string, code: number, hostToken?: string) => {
    const url = `http://test/api/room/${game}?code=${code}`;
    const init = {
        method: 'DELETE',
        ...(hostToken ? { headers: { [HOST_TOKEN_HEADER]: hostToken } } : {}),
    };
    return DELETE(new Request(url, init), ctx(game));
};

const claimSeatRoute = (game: string, code: number) =>
    CLAIM_SEAT(
        new Request(`http://test/api/room/${game}/seat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
        }),
        ctx(game),
    );

const LIVE = { kind: 'live' };

const openRoom = async (game: string, code: number): Promise<string> => {
    await reserveCode(code, game);
    const { hostToken } = await writeRoomIfAbsent(game, code, LIVE);
    if (!hostToken) throw new Error('The room already existed');
    return hostToken;
};

const sit = async (game: string, code: number) => {
    const claim = await claimSeat(game, code);
    if (!claim) throw new Error('The room is full');
    return claim;
};

describe('POST /api/room/[game] — the payload is public, so it can hold nothing', () => {
    it.each(gameManifests.map(({ id }) => id))(
        '%s refuses anything besides the marker',
        async (id) => {
            expect((await postJson(id, { payload: { ...LIVE, spySeat: 3 } })).status).toBe(400);
            expect((await postJson(id, { payload: { spySeat: 3 } })).status).toBe(400);
        },
    );

    it('resumes a room without minting its host token again', async () => {
        await openRoom('sintonia', 310001);
        const res = await postJson('sintonia', { code: 310001, payload: LIVE });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ code: 310001, value: LIVE, hostToken: null });
    });

    it('refuses to resume a code another game already owns (one code = one room)', async () => {
        await reserveCode(310003, 'spyfall');
        // A different game presenting the same six digits would break the arcade-wide identity a
        // join code now carries; the route must 409 rather than hand the code to a second room.
        expect((await postJson('sintonia', { code: 310003, payload: LIVE })).status).toBe(409);
    });
});

describe('GET /api/room/[game]', () => {
    it('returns the marker of a room, or null for an unknown code', async () => {
        await openRoom('spyfall', 310010);
        expect(await (await getRoom('spyfall', 310010)).json()).toEqual(LIVE);
        expect(await (await getRoom('spyfall', 310099)).json()).toBeNull();
    });
});

describe('/api/room/[game]/private — a secret is sealed to its seat', () => {
    const SECRET = { place: 'El faro', role: 'espía' };

    it('only the host writes it and only that seat reads it', async () => {
        const code = 310020;
        const hostToken = await openRoom('spyfall', code);
        const ana = await sit('spyfall', code);
        const bea = await sit('spyfall', code);

        expect((await putPrivate('spyfall', code, ana.seat, SECRET)).status).toBe(401);
        expect((await putPrivate('spyfall', code, ana.seat, SECRET, bea.token)).status).toBe(401);
        expect((await putPrivate('spyfall', code, ana.seat, SECRET, hostToken)).status).toBe(200);

        const own = await getPrivate('spyfall', code, ana.seat, ana.token);
        expect(await own.json()).toEqual({ value: SECRET });
        expect((await getPrivate('spyfall', code, ana.seat, bea.token)).status).toBe(401);
        expect((await getPrivate('spyfall', code, ana.seat)).status).toBe(401);
        const other = await getPrivate('spyfall', code, bea.seat, bea.token);
        expect(await other.json()).toEqual({ value: null });
    });

    it('400s a seat out of range', async () => {
        await openRoom('spyfall', 310021);
        expect((await getPrivate('spyfall', 310021, 0, 'x')).status).toBe(400);
        expect((await getPrivate('spyfall', 310021, MAX_SEAT + 1, 'x')).status).toBe(400);
    });
});

describe('DELETE /api/room/[game] — destroying a room is host-authoritative', () => {
    it('401s a delete with no host token, and leaves the room intact', async () => {
        const code = 320001;
        await reserveCode(code, 'sintonia');
        await writeRoomIfAbsent('sintonia', code, { kind: 'live' });

        // Without this gate, anyone who knew the code could wipe an in-progress game and squat its
        // freed code for a different game — DELETE was the one unauthenticated mutation.
        expect((await deleteRoom('sintonia', code)).status).toBe(401);
        expect(await readRoom('sintonia', code)).not.toBeNull();
    });

    it('401s a delete with the WRONG host token', async () => {
        const code = 320002;
        await reserveCode(code, 'sintonia');
        await writeRoomIfAbsent('sintonia', code, { kind: 'live' });
        expect((await deleteRoom('sintonia', code, 'not-the-host-token')).status).toBe(401);
        expect(await readRoom('sintonia', code)).not.toBeNull();
    });

    it('deletes the room when the real host token is presented', async () => {
        const code = 320003;
        await reserveCode(code, 'sintonia');
        const { hostToken } = await writeRoomIfAbsent('sintonia', code, { kind: 'live' });
        expect(hostToken).not.toBeNull();

        const res = await deleteRoom('sintonia', code, hostToken!);
        expect(res.status).toBe(200);
        expect(await readRoom('sintonia', code)).toBeNull();
    });
});

describe('POST /api/room/[game]/seat — a seat can only be claimed in a room that exists', () => {
    it('404s a claim against a code no room holds (no arbitrary-code token writes)', async () => {
        // Unguarded, this minted+stored a token for ANY 6-digit code — a cost/space DoS against
        // rooms that never existed. A real phone always has a live code from its host.
        const res = await claimSeatRoute('spyfall', 329999);
        expect(res.status).toBe(404);
    });

    it('hands out a seat + token in a room that exists', async () => {
        const code = 320010;
        await reserveCode(code, 'spyfall');
        await writeRoomIfAbsent('spyfall', code, LIVE);

        const res = await claimSeatRoute('spyfall', code);
        expect(res.status).toBe(200);
        const claim = (await res.json()) as { seat: number; token: string };
        expect(claim.seat).toBe(1);
        expect(typeof claim.token).toBe('string');
        expect(claim.token.length).toBeGreaterThan(0);
    });

    it('409s when the room has no seats left', async () => {
        const code = 320011;
        await openRoom('spyfall', code);
        for (let seat = 1; seat <= MAX_SEAT; seat += 1) await sit('spyfall', code);
        expect((await claimSeatRoute('spyfall', code)).status).toBe(409);
    });
});
