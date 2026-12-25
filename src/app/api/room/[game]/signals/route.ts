import { getServerGame } from '@/games/registry.server';
import { parseCode } from '@/platform/room';
import { readRoom } from '@/platform/room/room-store';
import { openSignalStream } from '@/platform/room/signal-stream';
import { parseChannels } from '@/platform/room/signals';
import { NextResponse } from 'next/server';

/**
 * The room's signal channel: `/api/room/[game]/signals`.
 *
 *   GET ?code=&channels=state,private → Server-Sent Events saying what changed, never its value
 *
 * No token is asked for because nothing secret is told: hearing `private` only means that it is
 * worth asking `/private`, and that endpoint does check the seat.
 */

type RouteContext = { params: Promise<{ game: string }> };

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: RouteContext) {
    const { game } = await params;
    const mod = getServerGame(game);
    if (!mod) return NextResponse.json({ error: `Unknown game: ${game}` }, { status: 404 });

    const query = new URL(request.url).searchParams;
    const code = parseCode(query.get('code'));
    const channels = parseChannels(query.get('channels'));
    if (code === null || channels === null) {
        return NextResponse.json({ error: 'Invalid or missing code/channels' }, { status: 400 });
    }

    try {
        if ((await readRoom(mod.namespace, code)) === null) {
            return NextResponse.json({ error: 'Room not found' }, { status: 404 });
        }
    } catch (error: unknown) {
        console.error(`Failed to open ${game} signals:`, error);
        return NextResponse.json({ error: 'Failed to open signals' }, { status: 500 });
    }

    const stream = openSignalStream({
        namespace: mod.namespace,
        code,
        channels,
        abort: request.signal,
    });
    if (!stream) return NextResponse.json({ error: 'Too many listeners' }, { status: 503 });

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            // Compression and proxy buffering would hold the events back.
            'Cache-Control': 'no-cache, no-transform',
            'X-Accel-Buffering': 'no',
        },
    });
}
