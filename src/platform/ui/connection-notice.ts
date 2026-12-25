import type { useConnection } from '@/platform/room/use-connection';

type ConnectionState = ReturnType<typeof useConnection>;

/**
 * What to tell people about the connection, or null when there is nothing to tell. Polling is a
 * normal way to play, so it only counts as a problem on the way back from a real cut.
 */
export function connectionNotice(connection: ConnectionState, recovering: boolean): string | null {
    if (connection === 'offline') return 'Sin conexión';
    if (connection === 'polling' && recovering) return 'Reconectando…';
    return null;
}
