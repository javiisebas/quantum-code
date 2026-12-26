// CI injects placeholder Upstash credentials: strip them BEFORE the stores pick their backend, so
// the routes and the test share the in-memory one.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.UPSTASH_REDIS_KV_REST_API_URL;
delete process.env.UPSTASH_REDIS_KV_REST_API_TOKEN;

import { afterEach, describe, expect, it, vi } from 'vitest';
import * as liveStore from '@/platform/room/live-store';
import { claimSeat, writeRoomIfAbsent } from '@/platform/room/room-store';
import { HOST_TOKEN_HEADER, SEAT_TOKEN_HEADER } from '@/platform/room/tokens';
import { GET as GET_INPUTS, POST as POST_INPUT } from './input/route';
import { GET as GET_PRIVATE } from './private/route';
import { GET as GET_STATE, PUT as PUT_STATE } from './state/route';

vi.mock('@/platform/room/live-store', { spy: true });

const GAME = 'bomba';
const ctx = { params: Promise.resolve({ game: GAME }) };

const request = (
    path: string,
    headers: Record<string, string> = {},
    method = 'GET',
    body?: object,
) =>
    new Request(`http://test/api/room/${GAME}/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        body: body && JSON.stringify(body),
    });

const asHost = (token: string) => ({ [HOST_TOKEN_HEADER]: token });
const asSeat = (token: string) => ({ [SEAT_TOKEN_HEADER]: token });

const table = async (code: number) => {
    const { hostToken } = await writeRoomIfAbsent(GAME, code, { kind: 'live' });
    const ana = await claimSeat(GAME, code);
    const bea = await claimSeat(GAME, code);
    if (!hostToken || !ana || !bea) throw new Error('The room already existed');
    return { hostToken, ana, bea };
};

afterEach(() => vi.restoreAllMocks());

describe('/input', () => {
    it('takes from each seat only what is its own, and shows it only to the host', async () => {
        const code = 330001;
        const { hostToken, ana, bea } = await table(code);
        const body = { code, round: 1, seat: ana.seat, value: 'croqueta' };
        const send = (headers = {}) => POST_INPUT(request('input', headers, 'POST', body), ctx);

        expect((await send()).status).toBe(401);
        expect((await send(asSeat(bea.token))).status).toBe(401);
        expect((await send(asSeat(ana.token))).status).toBe(200);

        const path = `input?code=${code}&round=1`;
        expect((await GET_INPUTS(request(path), ctx)).status).toBe(401);
        expect((await GET_INPUTS(request(path, asHost(ana.token)), ctx)).status).toBe(401);
        const seen = await GET_INPUTS(request(path, asHost(hostToken)), ctx);
        expect(await seen.json()).toEqual({ inputs: { [ana.seat]: 'croqueta' } });
    });
});

describe('/state', () => {
    it('is published only by the host', async () => {
        const code = 330002;
        const { hostToken, ana } = await table(code);
        const body = { code, rev: 1, state: { phase: 'play' } };
        const publish = (headers = {}) => PUT_STATE(request('state', headers, 'PUT', body), ctx);

        expect((await publish()).status).toBe(401);
        expect((await publish(asHost(ana.token))).status).toBe(401);
        expect((await publish(asHost(hostToken))).status).toBe(200);
        const seen = await GET_STATE(request(`state?code=${code}`), ctx);
        expect(await seen.json()).toEqual({ rev: 1, state: { phase: 'play' } });
    });
});

describe('when the store fails', () => {
    it('says so, instead of passing for a table where nobody has answered', async () => {
        const code = 330003;
        const { hostToken, ana } = await table(code);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(liveStore.readInputs).mockRejectedValueOnce(new Error('down'));
        vi.mocked(liveStore.readPrivate).mockRejectedValueOnce(new Error('down'));

        const inputs = request(`input?code=${code}&round=1`, asHost(hostToken));
        expect((await GET_INPUTS(inputs, ctx)).status).toBe(500);
        const own = request(`private?code=${code}&round=1&seat=${ana.seat}`, asSeat(ana.token));
        expect((await GET_PRIVATE(own, ctx)).status).toBe(500);
    });
});
