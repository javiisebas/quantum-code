# Quantum Arcade

A collection of **party games for one shared screen + everyone's phones**, built with the Next.js App
Router. One device is the **host** (the board/lobby everyone looks at); each player **joins from their phone**
with a 6-digit code (or by scanning a QR). Codenames was the first game; the repo is now a small **arcade
platform** you drop new games into.

## Games

| Game                                | Route               | Needs a big screen | Players |
| ----------------------------------- | ------------------- | ------------------ | ------- |
| **Código Secreto** (Codenames)      | `/host/codenames`   | yes                | 4–12    |
| **Chispas**                         | `/host/chispas`     | no                 | 3–10    |
| **El Camaleón**                     | `/host/camaleon`    | no                 | 3–12    |
| **Sintonía**                        | `/host/sintonia`    | no                 | 3–10    |
| **La Bomba**                        | `/host/bomba`       | no                 | 3–12    |
| **¿Dónde está el espía?** (Spyfall) | `/host/spyfall`     | no                 | 3–12    |
| **Impostor** (Undercover)           | `/host/undercover`  | no                 | 3–12    |
| **Hombres Lobo** (Werewolf)         | `/host/werewolf`    | no                 | 5–18    |
| **Pista única**                     | `/host/pista-unica` | no                 | 3–10    |
| **Sin decirlo**                     | `/host/sin-decirlo` | no                 | 4–12    |
| **Garabato**                        | `/host/garabato`    | no                 | 3–10    |

Every game has its own settings and word packs, takes the group's own lines («Lo vuestro»), survives a
reload of any device and lets the host play too, except where the host's screen is the board.

## Stack

- **Next.js 15** (App Router) + **React 19**, **TypeScript** (strict)
- **HeroUI** + **Tailwind CSS 3**, **Framer Motion**
- **Upstash Redis** as the room store (7-day TTL); in-memory fallback in dev

## Architecture

```
src/
  platform/            ← game-agnostic engine + shared UI (the product's spine)
    room/              join codes + arcade-wide code index, generic RoomStore<T>
                       (namespace+code, atomic SET-NX, seat claim), room HTTP client,
                       signal channel (SSE), server clock, host/player hooks
    events/            signed outbound webhooks + reportGameEvent for the host
    feedback/          synthesised sound + vibration cues, and the mute toggle
    ui/                shared primitives (Screen, TopBar, Surface, Button, Modal…) and
                       the shared screens (HostLobby, LobbyPanel, JoinScreen, RoomShare)
    persistence/       localStorage helpers + hooks
  games/
    registry.ts        catalogue (manifests) — the arcade landing reads this
    registry.server.ts server modules (namespace + payload validator per game)
    game-loaders.tsx   lazy Host/Player screens per game (code-split)
    _shared/           live/ (LiveLobby, LivePlayerShell, engine and session), options/ (settings,
                       packs, custom lines), secret/ (SecretCard)
    sintonia/ bomba/ garabato/ …   ← one folder per game
  app/
    page.tsx           arcade catalogue      /host/[game]   host screen (shared screen)
    join/              the ONE join screen    /join/[game]  a game's phone screen
    j/[code]/          short join link (what the QR encodes) → resolves to its game
    api/join/[code]/   code → game            /api/room/[game]  generic room API
```

The **room engine** is the reusable core: every game joins players the same way, and every game waits in the
same `LiveLobby`. The host's device runs the game and publishes what everyone may see; phones send inputs
and read their own secrets.

### Signals: phones hear about a change, then ask for it

`GET /api/room/<game>/signals?code=&channels=state,inputs,private` is a Server-Sent Events channel that says
**what** changed (`state` with its `rev`, `inputs`, `private`, `closed`, and a `ping` every 15 s) and never the
value nor whose it is, so listening needs no token. The client opens one connection per tab and room, and
fetches through the usual endpoints, which check who may see what. If the channel goes quiet it falls back to
fast polling; while it is healthy, polling is only a slow safety net.

### Where a secret may travel

| Channel      | Who writes         | Who reads                                                 |
| ------------ | ------------------ | --------------------------------------------------------- |
| room payload | host, once         | anyone with the code; only `{ kind: 'live' }` is accepted |
| `/state`     | host               | anyone with the code                                      |
| `/input`     | each seat, its own | host                                                      |
| `/private`   | host, per seat     | that seat only                                            |

A role, a word or a key goes through `/private` (`usePublishedPrivates` / `usePrivateState`), never through
the public state. More in [`docs/security-notes.md`](docs/security-notes.md).

### Webhooks

Set `QUANTUM_WEBHOOK_URL` and the arcade announces `room.created`, `game.started`, `game.ended` and
`room.closed`: a friendly line if the address belongs to Discord or Slack, signed JSON anywhere else.
Deliveries are retried after the response has been sent, so they never slow a game down, and they carry
numbers only, never a player's name. Payload, headers, retries and how to verify the signature:
[`docs/webhooks.md`](docs/webhooks.md).

### A join code is a PLATFORM identity, not a game's

Rooms are stored per game (`bomba:611274`), but codes are **reserved arcade-wide** in a `code:<code> → game`
index, so six digits name exactly one room. Codes are therefore minted by the **server** (`POST /api/room/
<game>` with no code → it allocates and reserves one): only the store can see every game's reservations.

That single invariant is what lets a player type a code and land in the right game — so the join flow asks for
**nothing but the code**. (It used to make the player pick the game from a list, which is a question only the
server can answer; picking wrong silently dropped them into an empty form for a game nobody was playing.)
`GET /api/join/<code>` resolves a code, and `/j/<code>` — the short link the QR encodes — redirects to it.

### Adding a game

1. Create `src/games/<id>/`, with `sintonia/` as the reference: `manifest.ts` (metadata, `howTo`, settings,
   packs), `content.ts` (the packs and how to read a custom line), `domain.ts` (pure rules, with tests),
   `use-<id>-engine.ts` (the host's engine, on `useEngineReducer`), `Host.tsx` inside `<LiveLobby>` and
   `Player.tsx` inside `<LivePlayerShell>`. Lobby, options, reloads, rematch and «Yo juego» come with them.
2. Register it in `registry.ts`, `registry.server.ts`, and `game-loaders.tsx`.

The catalogue, routing (`/host/<id>`, `/join/<id>`), the join flow, the `¿Cómo se juega?` modal (from
`manifest.howTo`) and the generic room API all pick it up automatically.

### UI conventions

- Every screen sits in `<Screen>`. `height="fit"` means **exactly one viewport, no page scroll** — the join
  code, the QR and the primary action are load-bearing and must never be scrolled to. Anything that can
  outgrow the screen (a roster, a results table) claims `flex-1 min-h-0` and scrolls **inside itself**.
- `short:` is a **height** breakpoint (`max-height: 720px`), not a width one: it's where a layout trades
  ceremony (padding, QR size, stacked → side-by-side) for information, so an SE-sized phone clips nothing.
- One primary action per screen. Navigation is chrome and lives in `<TopBar>`, never as a button competing
  with the CTA. A disabled control says what it is waiting for ("Faltan 2 jugadores"), rather than being
  explained by a caption underneath it.

### Shared pieces

Look here before writing a control: a game has none of its own.

| Piece                                                 | For                                                  |
| ----------------------------------------------------- | ---------------------------------------------------- |
| `Segmented`, `Switch`, `Stepper`                      | one choice of a few, on/off, a number                |
| `Countdown`                                           | a deadline in `serverNow()` time                     |
| `PlayerChips`, `PickPlayer`                           | who is ready or whose turn it is; voting for someone |
| `Podium`, `Confetti`                                  | the end of a game                                    |
| `ConnectionBadge`                                     | shows up only when the connection is in trouble      |
| `_shared/secret/SecretCard`                           | a face-down card, visible only while held            |
| `_shared/live/HostActions`, `PhoneStage`, `LiveBoard` | the host's buttons, a phone screen, the big screen   |
| `feedback(cue)`                                       | sound and vibration, muted by `SoundToggle`          |

### The brand mark has one source

`src/app/icon.svg` — the dark tile with the purple spy eye — is the **only** hand-edited icon. Everything
else is rasterized from it by `pnpm icons` and committed, so the tab, the installed PWA and the WhatsApp
share card can never drift apart:

| Generated                | Used as                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `src/app/favicon.ico`    | Tab icon fallback (16/32/48, from a chunkier variant — the corner dots and catchlight turn to mud below 32px) |
| `src/app/apple-icon.png` | iOS home screen (180, square and full-bleed; iOS applies its own mask)                                        |
| `src/app/og-glyph.png`   | The glyph inside `opengraph-image.tsx` (tile stripped — the card paints its own background)                   |

Edit `icon.svg`, run `pnpm icons`, commit the output. Never hand-edit a generated file.

## Getting started

Requires **Node 22+** and **pnpm 11+**.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Without Redis credentials the app uses an in-memory
store (dev only), so you can play locally on a single machine. To use Redis or any other variable, put it
in `.env.local`.

### Environment variables

| Variable                   | Description                                                                                                                                               |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UPSTASH_REDIS_REST_URL`   | REST URL of your Upstash database                                                                                                                         |
| `UPSTASH_REDIS_REST_TOKEN` | REST token of your Upstash database                                                                                                                       |
| `QUANTUM_WEBHOOK_URL`      | _(optional)_ Where to announce room events; several addresses separated by commas. A secret: never log it                                                 |
| `QUANTUM_WEBHOOK_SECRET`   | _(optional)_ Signs every delivery with HMAC-SHA256 ([how to verify](docs/webhooks.md))                                                                    |
| `NEXT_PUBLIC_SITE_URL`     | _(optional)_ Overrides the base URL used for OG/canonical metadata. On Vercel this defaults to the production domain — set it only behind a custom domain |

## Scripts

| Script           | Description                      |
| ---------------- | -------------------------------- |
| `pnpm dev`       | Start the dev server             |
| `pnpm build`     | Production build                 |
| `pnpm lint`      | ESLint (Next.js flat config)     |
| `pnpm typecheck` | `tsc --noEmit`                   |
| `pnpm test`      | Vitest (domain + platform)       |
| `pnpm format`    | Format with Prettier             |
| `pnpm icons`     | Regenerate icons from `icon.svg` |

Continuous integration (audit, type check, lint, test, build) runs on every push and PR via
[GitHub Actions](.github/workflows/ci.yml).
