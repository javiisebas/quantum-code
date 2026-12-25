import type { ComponentType } from 'react';

/**
 * How a game distributes secret information to phones:
 *  - 'shared'      → every joined phone sees the SAME secret (e.g. Codenames: the
 *                    spymasters all read the same colour map).
 *  - 'per-player'  → every phone sees a DIFFERENT secret, claimed by seat (e.g.
 *                    Spyfall / Undercover: each player gets their own card).
 */
export type GameSecrecy = 'shared' | 'per-player';

/** One thing the host can adjust before a round. `id` is what the game asks for by name. */
export type GameSetting = { id: string; label: string; hint?: string } & (
    | { kind: 'choice'; options: { value: string; label: string }[]; default: string }
    | { kind: 'toggle'; default: boolean }
    | { kind: 'number'; min: number; max: number; step?: number; unit?: string; default: number }
);

/** A themed deck, by name only: its cards live in the game's `content.ts` under the same id. */
export interface GamePack {
    id: string;
    label: string;
    hint?: string;
}

/**
 * A game's cards (`games/<id>/content.ts`). Kept apart from the manifest because it carries
 * functions and hundreds of strings, and the landing page imports every manifest.
 */
export interface GameContent<T> {
    /** Cards by pack id. With no `manifest.packs`, every pack is always in the deck. */
    packs: Record<string, T[]>;
    /** Stable identity of a card: what the draw memory remembers and what makes two cards equal. */
    idOf: (item: T) => string;
    /** Fewest cards a round can be dealt from. */
    minItems: number;
    /** «Lo vuestro»: lets the host write cards, one per line. `null` rejects the line. */
    custom?: {
        placeholder: string;
        help: string;
        maxItems: number;
        parseLine: (line: string) => T | null;
    };
}

/**
 * Static, server-safe metadata describing a game. Pure data (no React), so it can be
 * imported by the arcade landing (server component) and by the API validators alike.
 */
export interface GameManifest {
    /** Stable id; also the Redis namespace and the URL segment (`/host/<id>`). */
    id: string;
    /** Display name, e.g. "Código Secreto". */
    name: string;
    /** One-line pitch shown on the arcade card. */
    tagline: string;
    /** Emoji used as the card glyph / favicon-ish marker. */
    emoji: string;
    /** Tailwind colour family token for card theming, e.g. 'purple' | 'rose' | 'emerald'. */
    accent: string;
    /** Player-count bounds (soft — used for copy + validation hints). */
    minPlayers: number;
    maxPlayers: number;
    /** Human-readable player count, e.g. "4+" or "3–8". */
    players: string;
    /** Human-readable typical duration, e.g. "15 min". */
    duration: string;
    /** Secret-distribution model (drives the join/seat flow). */
    secrecy: GameSecrecy;
    /**
     * Whether the game needs a screen EVERYONE can see, because that screen is an instrument
     * of the game itself — Sintonía's dial, Código Secreto's 25-word board. When false, the
     * phones carry all the information a player needs and the host device is only the
     * engine/lobby, so a group of four phones and no TV can play.
     *
     * The catalogue states it before you choose («Solo móviles» / «Necesita una pantalla»):
     * letting that group start a game they cannot actually play is the real failure this
     * field exists to prevent. See docs/host-also-plays.md.
     */
    needsSharedScreen: boolean;
    /**
     * How to play, as ordered steps — the content of the shared "¿Cómo se juega?" modal every
     * game now has. Rules used to be a single `hint` string dumped at the bottom of the lobby
     * (below the CTA, competing with it and pushing the screen past the fold), and only
     * Codenames had a real explanation — buried in its own bespoke dock. Structuring them here
     * lets one component render all eight identically, and keeps the lobby itself clean.
     *
     * Keep each step one short sentence, second person, imperative. 3–5 steps.
     */
    howTo: string[];
    /** What the host can adjust, in the order the options window shows it. */
    settings?: GameSetting[];
    /** Decks the host can combine. The FIRST one is on by default, and is the fallback deck. */
    packs?: GamePack[];
}

/**
 * Server-side game module: the manifest plus the pieces the generic room API needs
 * to store and validate a room's payload for this game.
 */
export interface GameServerModule {
    manifest: GameManifest;
    /** Redis namespace for this game's rooms (defaults to `manifest.id`). */
    namespace: string;
    /** Validate an untrusted room payload before it is written to the store. */
    validatePayload: (payload: unknown) => boolean;
    /**
     * For per-player-secret games: project the FULL stored payload down to the slice a
     * single `seat` may see, so `GET /api/room/[game]` never sends one phone another seat's
     * secret. When present, the room read is seat-token gated and returns only this seat's
     * view; when absent (shared games like Codenames, or live games), the read returns the
     * full payload as before. Receives the stored payload as `unknown` — each game casts it.
     */
    projectForSeat?: (payload: unknown, seat: number) => unknown;
}

/**
 * Client-side game module: the manifest plus the two screens every game provides.
 *  - `Host`   → the shared "board" screen (creates the room, shows the join code/QR).
 *  - `Player` → the phone screen for a joined player (null code → show a join form).
 */
export interface GameClientModule {
    manifest: GameManifest;
    Host: ComponentType;
    Player: ComponentType<{ code: number | null }>;
}
