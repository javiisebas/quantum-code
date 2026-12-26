import { getServerGame } from '@/games/registry.server';
import { emitRoomEvent } from '@/platform/events/webhooks';
import { parseCode } from '@/platform/room';
import { clearState } from '@/platform/room/live-store';
import {
    allocateCode,
    deleteRoom,
    readRoom,
    releaseCode,
    reserveCode,
    verifyHost,
    writeRoomIfAbsent,
} from '@/platform/room/room-store';
import { HOST_TOKEN_HEADER } from '@/platform/room/tokens';
import { NextResponse, after } from 'next/server';

/**
 * Generic room endpoint shared by every game: `/api/room/[game]`.
 *
 *   GET    ?code=          → the room's payload, or null when unknown
 *   POST   {code,payload}  → atomically create-if-absent; returns { value, hostToken }
 *   DELETE ?code=          → release the room
 *
 * The game id in the path selects the Redis namespace and payload validator from the server
 * registry, so one route serves all games. The payload is public to whoever has the code and
 * never holds a secret: those travel through `/private`, sealed per seat.
 */

type RouteContext = { params: Promise<{ game: string }> };

const unknownGame = (game: string) =>
    NextResponse.json({ error: `Unknown game: ${game}` }, { status: 404 });

const invalidCode = () =>
    NextResponse.json({ error: 'Invalid or missing code parameter' }, { status: 400 });

export async function GET(request: Request, { params }: RouteContext) {
    const { game } = await params;
    const mod = getServerGame(game);
    if (!mod) return unknownGame(game);

    const url = new URL(request.url);
    const code = parseCode(url.searchParams.get('code'));
    if (code === null) return invalidCode();

    try {
        const payload = await readRoom(mod.namespace, code);
        if (payload === null) return NextResponse.json(null);

        return NextResponse.json(payload);
    } catch (error: unknown) {
        console.error(`Failed to read ${game} room:`, error);
        return NextResponse.json({ error: 'Failed to read room' }, { status: 500 });
    }
}

export async function POST(request: Request, { params }: RouteContext) {
    const { game } = await params;
    const mod = getServerGame(game);
    if (!mod) return unknownGame(game);

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const { code: rawCode, payload } = (body ?? {}) as { code?: unknown; payload?: unknown };

    if (!mod.validatePayload(payload)) {
        return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    // Two shapes, one endpoint:
    //   { payload }        → OPEN a room: the server mints a code that is free across the whole
    //                        arcade (only it can see every game's reservations).
    //   { code, payload }  → RESUME a room: the host reloaded and re-presents its persisted
    //                        code, so the room (and its code reservation) are re-ensured.
    const resuming = rawCode !== undefined && rawCode !== null;
    const code = resuming
        ? parseCode(typeof rawCode === 'number' ? String(rawCode) : String(rawCode))
        : null;

    if (resuming && code === null) {
        return invalidCode();
    }

    try {
        let roomCode: number;

        if (code === null) {
            roomCode = await allocateCode(game);
        } else {
            // Re-reserving our own code is idempotent; a code held by ANOTHER game means these
            // six digits already name a different room, and handing it out twice would break the
            // one-code-one-room guarantee the whole join flow now rests on.
            const owner = await reserveCode(code, game);
            if (owner !== game) {
                return NextResponse.json({ error: 'Code already in use' }, { status: 409 });
            }
            roomCode = code;
        }

        // Atomic create-if-absent. Return the AUTHORITATIVE payload (whoever won the
        // race), so the host and every joined phone converge on the same room, plus the
        // minted host token (null unless THIS call created the room — see RoomCreation).
        const {
            value: stored,
            created,
            hostToken,
        } = await writeRoomIfAbsent(mod.namespace, roomCode, payload);
        // Fire the webhook exactly once, only when this call actually created the room,
        // and as post-response work so a slow/failing hook never blocks the response
        // (and isn't dropped when the serverless function freezes on return).
        if (created) {
            after(() => emitRoomEvent({ type: 'room.created', game, code: roomCode }));
        }
        return NextResponse.json({ code: roomCode, value: stored, hostToken });
    } catch (error: unknown) {
        console.error(`Failed to save ${game} room:`, error);
        return NextResponse.json({ error: 'Failed to save room' }, { status: 500 });
    }
}

export async function DELETE(request: Request, { params }: RouteContext) {
    const { game } = await params;
    const mod = getServerGame(game);
    if (!mod) return unknownGame(game);

    const code = parseCode(new URL(request.url).searchParams.get('code'));
    if (code === null) return invalidCode();

    // DELETE is host-authoritative: it wipes the room (payload + every seat's token) and frees the
    // code back to the pool. Without this check any device that knew the code could destroy an
    // in-progress game and then squat its freed code for a different game — it was the lone
    // unauthenticated mutation, while every sibling route (state/input/private) is token-gated.
    const hostToken = request.headers.get(HOST_TOKEN_HEADER);
    if (!hostToken || !(await verifyHost(mod.namespace, code, hostToken))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        // First the state, then the news: a phone that hears it and looks must find nothing.
        await clearState(mod.namespace, code);
        const success = await deleteRoom(mod.namespace, code);
        // Hand the code back to the pool whether or not a payload was there to remove: the
        // reservation outlives the room otherwise, and a released room's code should be
        // reusable immediately rather than squatting the index until its TTL lapses.
        await releaseCode(code, game);
        if (!success) {
            return NextResponse.json(
                { error: 'Room not found or could not be deleted' },
                { status: 404 },
            );
        }
        after(() => emitRoomEvent({ type: 'room.closed', game, code }));
        return NextResponse.json({ message: 'Room deleted successfully' });
    } catch (error: unknown) {
        console.error(`Failed to delete ${game} room:`, error);
        return NextResponse.json({ error: 'Failed to delete room' }, { status: 500 });
    }
}
