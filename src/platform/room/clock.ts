/**
 * The server's clock, as this device can best tell.
 *
 * Phones disagree by seconds, so a deadline that travels between them (`endsAt`) is written and
 * read with `serverNow()` on every device.
 */

/** Response header with the server's time in epoch ms. */
export const SERVER_TIME_HEADER = 'x-server-time';

/** After this a sample gives way to any newer one, in case the device's clock was changed. */
const SAMPLE_LIFE_MS = 5 * 60_000;

export const createClock = (localNow: () => number = () => Date.now()) => {
    let offset = 0;
    let best: { roundTrip: number; at: number } | null = null;

    return {
        now: () => Math.round(localNow() + offset),

        /** A request and its answer. The shorter the round trip, the smaller the possible error. */
        observe: (serverTime: number, sentAt: number, receivedAt = localNow()) => {
            const roundTrip = receivedAt - sentAt;
            if (!Number.isFinite(serverTime) || roundTrip < 0) return;
            const usable = best !== null && Math.abs(receivedAt - best.at) <= SAMPLE_LIFE_MS;
            if (usable && best !== null && roundTrip > best.roundTrip) return;
            best = { roundTrip, at: receivedAt };
            offset = serverTime - (sentAt + receivedAt) / 2;
        },

        /**
         * A message the server sent on its own. Nothing arrives before it is sent, so it only
         * tells how far behind this clock is AT LEAST.
         */
        observeOneWay: (serverTime: number) => {
            if (!Number.isFinite(serverTime)) return;
            const atLeast = serverTime - localNow();
            if (best === null || atLeast > offset) offset = atLeast;
        },
    };
};

/** This tab's clock, fed by every live request and by the signal channel. */
export const serverClock = createClock();

/** The current time on the server, in epoch ms. */
export const serverNow = (): number => serverClock.now();
