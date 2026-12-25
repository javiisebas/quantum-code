/**
 * The vocabulary of the room's signal channel (`/api/room/[game]/signals`), shared by the server
 * that emits it and the browser that listens.
 *
 * A signal says WHAT changed, never the value and never whose it is: whoever hears it asks for the
 * data through the usual endpoints, which check who may see what. That is why listening needs no
 * token.
 */

export const SIGNAL_CHANNELS = ['state', 'inputs', 'private', 'presence'] as const;
export type SignalChannel = (typeof SIGNAL_CHANNELS)[number];

export type RoomSignal =
    | { type: 'state'; rev: number }
    | { type: 'inputs' }
    | { type: 'private' }
    | { type: 'presence' }
    | { type: 'closed' };

/** Proxies drop idle connections, and the browser only knows the channel is alive by hearing it. */
export const PING_MS = 15_000;

/** Parse `state,private`. Null when it is empty or names a channel that does not exist. */
export const parseChannels = (raw: string | null): SignalChannel[] | null => {
    const names = new Set((raw ?? '').split(','));
    const channels = SIGNAL_CHANNELS.filter((channel) => names.has(channel));
    return channels.length > 0 && channels.length === names.size ? channels : null;
};
