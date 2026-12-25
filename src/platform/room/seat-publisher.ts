import { createLatestSender, type LatestSender } from './latest-sender';

/**
 * Publishes something different to each seat, the newest value of each one until it lands.
 *
 * One sender per seat: with a single one, the value for a seat would replace the one still waiting
 * for another.
 */
export interface SeatPublisher<J> {
    /** Send whatever changed since the last call. */
    publish: (jobs: ReadonlyMap<number, J>) => void;
    start: () => void;
    stop: () => void;
}

export const createSeatPublisher = <J>(send: (job: J) => Promise<void>): SeatPublisher<J> => {
    const senders = new Map<number, LatestSender<J>>();
    const published = new Map<number, string>();

    return {
        publish: (jobs) => {
            for (const [seat, job] of jobs) {
                const fingerprint = JSON.stringify(job);
                if (published.get(seat) === fingerprint) continue;
                published.set(seat, fingerprint);
                const sender = senders.get(seat) ?? createLatestSender(send);
                senders.set(seat, sender);
                sender.push(job);
            }
        },
        start: () => senders.forEach((sender) => sender.start()),
        stop: () => senders.forEach((sender) => sender.stop()),
    };
};
