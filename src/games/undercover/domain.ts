/**
 * Undercover ("Impostor de palabras") domain.
 *
 * Every player but a few is told the SAME civilian word; the remaining players are the
 * undercovers, who receive a different but similar word instead. Nobody is told whether
 * they are an undercover — everyone just gets a word. Each round, players describe their
 * word with a single word and try to unmask the impostors. Each phone reads its own
 * seat's word from the shared payload.
 */

/** Two similar-but-different words. Which side the civilians get is decided at the deal. */
export type WordPair = readonly [string, string];

/** Longest word a card can show; also what the room API accepts. */
export const MAX_WORD_LENGTH = 60;

/** Fewest players for a Mr. White: below this, one infiltrator is already the most a table takes. */
export const MIN_PLAYERS_FOR_MR_WHITE = 5;

/** A published Undercover room: one word per seat, and which seats are undercovers. */
export interface UndercoverRoom {
    /** wordBySeat[i] is the word for seat i+1. Empty for Mr. White, and only for him. */
    wordBySeat: string[];
    /** 1-based seats that received the undercover word (sorted ascending). */
    undercoverSeats: number[];
    /** 1-based seat that was dealt no word, when the round has a Mr. White. */
    mrWhiteSeat?: number;
}

export interface UndercoverDeal {
    count: number;
    pair: WordPair;
    impostors?: 'auto' | number;
    mrWhite?: boolean;
}

const shuffle = <T>(items: T[]): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

/**
 * How many infiltrators a table of `count` gets. Civilians always outnumber them, Mr. White
 * included, whatever the host asked for: otherwise the impostors win by simply raising a hand.
 */
export const planInfiltrators = ({
    count,
    impostors = 'auto',
    mrWhite = false,
}: Omit<UndercoverDeal, 'pair'>): { impostors: number; mrWhite: boolean } => {
    const hasMrWhite = mrWhite && count >= MIN_PLAYERS_FOR_MR_WHITE;
    const most = Math.max(1, Math.floor((count - 1) / 2) - (hasMrWhite ? 1 : 0));
    const wanted = impostors === 'auto' ? (count < 7 ? 1 : 2) : Math.floor(impostors);
    return { impostors: Math.min(most, Math.max(1, wanted)), mrWhite: hasMrWhite };
};

/** Deal a round: a random side of the pair to the civilians and the other to the impostors. */
export const buildUndercover = (deal: UndercoverDeal): UndercoverRoom => {
    const { count, pair } = deal;
    const plan = planInfiltrators(deal);
    const [civilian, undercover] = Math.random() < 0.5 ? pair : [pair[1], pair[0]];

    const seats = shuffle(Array.from({ length: count }, (_, i) => i + 1)); // 1-based
    const undercoverSeats = seats.slice(0, plan.impostors).sort((a, b) => a - b);
    const mrWhiteSeat = plan.mrWhite ? seats[plan.impostors] : undefined;

    const wordBySeat = Array.from({ length: count }, (_, i) => {
        if (i + 1 === mrWhiteSeat) return '';
        return undercoverSeats.includes(i + 1) ? undercover : civilian;
    });

    return mrWhiteSeat === undefined
        ? { wordBySeat, undercoverSeats }
        : { wordBySeat, undercoverSeats, mrWhiteSeat };
};

/**
 * The single-seat slice an Undercover phone is allowed to receive: only this seat's word
 * (or the "table full" marker for a seat beyond the dealt count). It deliberately carries
 * NO `undercoverSeats`, so no phone can tell who the impostors are. Mr. White is the one player
 * who does know what he is: he has no word.
 */
export type UndercoverSeatView =
    | { kind: 'word'; seat: number; word: string }
    | { kind: 'mr-white'; seat: number }
    | { kind: 'full'; seat: number };

/**
 * Project an Undercover room down to what `seat` (1-based) may see. Pure and server-side:
 * only that seat's word crosses the wire — the list of undercover seats never leaves the
 * server.
 */
export const projectUndercover = (payload: UndercoverRoom, seat: number): UndercoverSeatView => {
    if (seat > payload.wordBySeat.length) return { kind: 'full', seat };
    if (seat === payload.mrWhiteSeat) return { kind: 'mr-white', seat };
    return { kind: 'word', seat, word: payload.wordBySeat[seat - 1] };
};
