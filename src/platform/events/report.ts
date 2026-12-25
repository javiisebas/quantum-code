import { HOST_TOKEN_HEADER } from '@/platform/room/tokens';
import type { EventMeta, GameEventType } from './room-event';

/**
 * Tell the server a game started or ended, so it can notify the configured webhooks. Never
 * rejects: a game must not notice that nobody heard about it.
 */
export const reportGameEvent = async ({
    game,
    code,
    hostToken,
    type,
    meta,
}: {
    game: string;
    code: number;
    hostToken: string;
    type: GameEventType;
    meta?: EventMeta;
}): Promise<void> => {
    try {
        await fetch(`/api/room/${encodeURIComponent(game)}/event`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', [HOST_TOKEN_HEADER]: hostToken },
            body: JSON.stringify({ code, type, meta }),
            // The host often leaves the page right after the final screen.
            keepalive: true,
        });
    } catch {
        // Best-effort by contract.
    }
};
