import { getServerGame } from '@/games/registry.server';
import { isEventMeta, isGameEventType } from '@/platform/events/room-event';
import { emitRoomEvent } from '@/platform/events/webhooks';
import { parseCode } from '@/platform/room';
import { verifyHost } from '@/platform/room/room-store';
import { HOST_TOKEN_HEADER } from '@/platform/room/tokens';
import { NextResponse, after } from 'next/server';

/**
 * What only the host knows: `/api/room/[game]/event`.
 *
 *   POST { code, type, meta? } → announce that a game started or ended (host token required)
 *
 * The room's own lifecycle (`room.created`, `room.closed`) is emitted by the server and refused
 * here, and `meta` takes numbers only.
 */

type RouteContext = { params: Promise<{ game: string }> };

export async function POST(request: Request, { params }: RouteContext) {
    const { game } = await params;
    const mod = getServerGame(game);
    if (!mod) return NextResponse.json({ error: `Unknown game: ${game}` }, { status: 404 });

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const {
        code: rawCode,
        type,
        meta,
    } = (body ?? {}) as { code?: unknown; type?: unknown; meta?: unknown };
    const code = parseCode(
        typeof rawCode === 'number' || typeof rawCode === 'string' ? String(rawCode) : null,
    );

    if (code === null || !isGameEventType(type) || (meta !== undefined && !isEventMeta(meta))) {
        return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const token = request.headers.get(HOST_TOKEN_HEADER);

    try {
        if (!token || !(await verifyHost(mod.namespace, code, token))) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        after(() => emitRoomEvent({ type, game, code, ...(meta ? { meta } : {}) }));
        return NextResponse.json({ ok: true }, { status: 202 });
    } catch (error: unknown) {
        console.error(`Failed to announce ${game} event:`, error);
        return NextResponse.json({ error: 'Failed to announce event' }, { status: 500 });
    }
}
