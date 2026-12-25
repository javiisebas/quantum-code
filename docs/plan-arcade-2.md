# Arcade 2: conexiones, opciones, contenido, interfaz y juegos nuevos

Encargo (25-dic-2026): un arcade más potente, configurable y profesional, con más contenido y más
juegos. Este documento es el contrato entre quienes construyen a la vez. **Las firmas de aquí no se
cambian**: si una no sirve, se avisa al integrador.

## Reglas para todos

- Cada fichero tiene un dueño. Quien necesite algo de otro usa la firma de este documento aunque el
  fichero todavía no exista.
- Se reutilizan los componentes de `src/platform/ui`. Nada de variantes locales de botón, tarjeta,
  selector o contador. Reglas de pantalla: las del README (`<Screen height="fit">`, `short:`, una sola
  acción principal, la navegación en `<TopBar>`, un control desactivado dice a qué espera).
- Texto visible en español de España, de tú, corto y natural. Código y comentarios en inglés; los
  comentarios solo explican un porqué que no se ve en el código.
- Nada secreto en el estado público ni en el payload de sala de un juego en directo.
- La lógica de un juego es pura y vive en `domain.ts` con sus pruebas. Todo lo que llega de un móvil se
  valida al leerlo.
- `git`, `tsc`, las pruebas y la compilación no los lanza ningún constructor: la puerta es el CI.

## Ola 0: la base

### A. Transporte (`src/platform/room/**`, `src/app/api/room/**` salvo `event/`)

- `GET /api/room/[game]/signals?code=&channels=state,private` es un canal SSE que solo avisa de qué
  cambió: eventos `ready`, `state` (con `rev`), `inputs`, `private`, `presence`, `closed` y `ping` cada
  15 s. Nunca dice de qué asiento. 404 si la sala no existe; tope por sala y por proceso; el servidor
  cierra a los 10 min.
- El bus vive en `globalThis` y se avisa DENTRO de las funciones exportadas de los almacenes, después
  de escribir. Cabeceras `Cache-Control: no-cache, no-transform` y `X-Accel-Buffering: no`.
- Cliente: una sola conexión por pestaña y sala, contando usos. Se suscribe, espera `ready` y entonces
  pide todo. Si pasan 35 s sin `ping`, vuelve al sondeo rápido. Reabre a mano con espera creciente y al
  volver a primer plano (`visibilitychange`, `pageshow`, `online`). Una petición en vuelo por canal más
  una pendiente, con 300 ms de separación mínima. Con el canal sano, el sondeo baja a 5 s.
- Los ganchos actuales conservan su firma. Se añaden:

```ts
// use-live-room.ts
usePublishedPrivates<V>(args: { game; code; round; values: Record<number, V> | null; hostToken; enabled? }): void
// clock.ts: la hora del servidor, corregida con la muestra de menor ida y vuelta
serverNow(): number
// use-connection.ts
useConnection(): 'live' | 'polling' | 'offline'
```

### B. Vestíbulo, partida y Sintonía (`src/games/_shared/live/**`, `src/games/sintonia/**`, `src/platform/device/**`)

```ts
interface LiveSession<T = unknown> {
    code: number;
    hostToken: string;
    players: LivePlayer[];
    hostSeat: HostSeat | null;
    /** Opciones ya validadas y mazo listo para sacar cartas. */
    options: GameOptions<T>;
    /** Número de canal de entradas y privados para el paso `n` de ESTA partida. Nunca se repite
     *  entre partidas de la misma sala. El motor lo PUBLICA en su estado; el móvil no lo calcula. */
    bucket: (n: number) => number;
    /** Estado del motor guardado en este dispositivo, o null si la partida es nueva. */
    saved: unknown;
    save: (engine: unknown) => void;
    /** Partida terminada: borra lo guardado y avisa al webhook. */
    finish: (meta?: Record<string, number>) => void;
    /** Vuelve al vestíbulo con la misma sala, para que entre más gente o cambiar opciones. */
    toLobby: () => void;
}
<LiveLobby game content={GameContent<T> | undefined} hostCanPlay>{(session) => …}</LiveLobby>

/** useReducer que se guarda solo y se recupera al recargar. `revive` devuelve null si no se fía. */
useEngineReducer<G, A>(args: { session; reducer; create: () => G; revive: (raw: unknown) => G | null }): [G, Dispatch<A>]
/** Botonera del anfitrión: una acción principal y las secundarias. Vale en el tablero y en el móvil. */
<HostActions primary={{ label, onPress, isDisabled?, accentClass }} secondary={[{ label, onPress }]} />
/** Mantiene encendida la pantalla mientras está montado. */
useWakeLock(active: boolean): void
```

- La partida se guarda en `quantum:live-session:<juego>`, aparte del vestíbulo, con versión, sala y
  fecha; caduca a las 6 h. Se espera a `resumeRoom` antes de montar el motor: si la sala se ha
  recreado, se descarta. Siempre se puede «Empezar de cero».
- Un móvil cuyo asiento ya no vale (401) suelta el asiento y pide otro.

### C. Opciones y packs (`src/games/types.ts`, `src/games/_shared/options/**`, `src/games/_shared/PerPlayerHost.tsx`, `src/games/undercover/**`)

```ts
// types.ts
type GameSetting = { id: string; label: string; hint?: string } & (
    | { kind: 'choice'; options: { value: string; label: string }[]; default: string }
    | { kind: 'toggle'; default: boolean }
    | { kind: 'number'; min: number; max: number; step?: number; unit?: string; default: number });
GameManifest.settings?: GameSetting[];
GameManifest.packs?: { id: string; label: string; hint?: string }[];   // el primero, activo por defecto

// games/<id>/content.ts
interface GameContent<T> {
    packs: Record<string, T[]>;
    idOf: (item: T) => string;
    minItems: number;
    custom?: { placeholder: string; help: string; maxItems: number; parseLine: (line: string) => T | null };
}

// _shared/options/index.ts
interface GameOptions<T> {
    settings: { number(id: string): number; flag(id: string): boolean; choice(id: string): string };
    /** Saca `n` elementos distintos. No repite entre partidas hasta agotar el mazo. */
    draw: (n: number) => T[];
    /** Todo el contenido elegido, para el juego que necesita la lista entera. */
    items: T[];
}
useGameOptions<T>(manifest, content?): { options: GameOptions<T>; summary: string; ready: boolean; edit: ReactNode }
```

- `edit` es el botón «Opciones» con su ventana: ajustes, packs y «Lo vuestro». Se recuerda por juego
  en el dispositivo. Un ajuste guardado que ya no existe o no vale vuelve a su valor por defecto.
- `PerPlayerHost` pasa a `build({ count, options })` y recibe `content`. Impostor es el ejemplo: reparte
  al azar qué palabra de la pareja toca a los civiles.

### D. Avisos, sonido y altas (`src/platform/events/**`, `src/platform/feedback/**`, `src/app/api/room/[game]/event/**`, `src/games/{registry.ts,registry.server.ts,game-loaders.tsx,_shared/accents.ts}`, carpetas nuevas de juego, `docs/webhooks.md`)

- Webhook: `QUANTUM_WEBHOOK_URL` admite varias direcciones separadas por comas y
  `QUANTUM_WEBHOOK_SECRET` firma cada envío (HMAC-SHA256 de `timestamp.cuerpo`). Identificador de
  entrega, 5 s de límite y tres intentos. Si la dirección es de Discord o de Slack, manda el mensaje en
  su formato. Eventos: `room.created`, `game.started`, `game.ended`, `room.closed`. Solo números en
  `meta`; nunca nombres.
- `POST /api/room/[game]/event` con el token del anfitrión, y `reportGameEvent({ game, code, hostToken, type, meta? })`.
- `feedback(cue)` con `'tap' | 'lock' | 'turn' | 'tick' | 'reveal' | 'success' | 'fail' | 'boom'`: sonido
  sintetizado y vibración. `<SoundToggle />` lo silencia y lo recuerda. Respeta el primer toque que
  exigen los navegadores.
- Tres juegos dados de alta con pantallas provisionales: `pista-unica` (Pista única), `sin-decirlo`
  (Sin decirlo) y `garabato` (Garabato), con acento propio cada uno.

### E. Piezas de interfaz (ficheros nuevos de `src/platform/ui/`)

```ts
<Segmented options={[{ value, label }]} value onChange accentClass aria-label />
<Switch checked onChange label hint? />
<Stepper value min max step? unit? onChange label />
<Countdown endsAt={number | null} totalMs size?="sm" | "lg" onDone? />   // endsAt en hora de serverNow()
<PlayerChips players={[{ seat, name, status?: 'ready' | 'waiting' | 'active' | 'out', note? }]} me? accentChip />
<PickPlayer players value onChange disabledSeats? accentClass />          // votar o elegir a alguien
<ConnectionBadge />                                                       // solo aparece si hay problemas
```

## Ola 1: todos los juegos sobre la misma base

La auditoría (25-dic) encontró que los cuatro juegos de carta secreta reparten y se desentienden: sin
nombres, sin voto, sin cierre, y cada ronda obliga a volver a escanear. **Los once juegos pasan a
`LiveLobby`.** El secreto de cada uno viaja por su canal privado (`usePublishedPrivates` y
`usePrivateState`), nunca en el estado público ni en el payload. `PerPlayerHost`, `PlayerShell`,
`RoundFullCard`, `SecretCardScreen` y `projectForSeat` desaparecen al final de la ola.

Un dueño por carpeta de juego. Referencia: `src/games/sintonia/**`. En todos:

1. `Host.tsx` (tablero para la tele), `Player.tsx` (vista de móvil, que también usa el anfitrión cuando
   juega), motor sin vista en `use-<juego>-engine.ts` con `useEngineReducer`, `domain.ts` puro con
   pruebas, `content.ts` con packs y `manifest.ts` con ajustes.
2. «Yo juego» salvo que se diga lo contrario; recarga, vuelta a la sala, revancha y ronda siguiente sin
   volver a escanear.
3. Nadie espera sin nada que hacer o que mirar. Lo que puede pasar solo, pasa solo; el anfitrión tiene
   siempre una salida para no quedarse bloqueado por alguien que se ha ido.
4. En la tele, lo importante se lee desde el sofá (`tv:`). En el móvil, todo cabe en 375x667 sin
   desplazar y la acción queda al alcance del pulgar.
5. Un cierre con gracia: quién ha ganado y por qué, y el botón de seguir.
6. Los juegos funcionan sin tele salvo Código Secreto.

Piezas de apoyo, con dueño:

```ts
// _shared/secret/SecretCard.tsx (dueño: Impostor)
/** Carta boca abajo, idéntica para todos los papeles; se ve solo mientras se mantiene pulsada
 *  (o con la barra espaciadora). `peeked` se avisa la primera vez que alguien la mira. */
<SecretCard accentClass onPeek? hint?>{contenido}</SecretCard>
// _shared/live/tally.ts (dueño: Impostor)
/** Recuento de votos `{ votante: votado }`: total por asiento y quiénes van en cabeza. */
tally(votes: Record<number, number>): { counts: Record<number, number>; leaders: number[] }
```

- **Pista única** (cooperativo, 3 a 10): todos menos uno ven la palabra y escriben una pista de una
  palabra; las repetidas se anulan antes de que la vea quien adivina.
- **Sin decirlo** (por equipos, 4 a 12): describe la palabra sin decir las prohibidas, contrarreloj; el
  rival vigila desde su móvil.
- **Garabato** (3 a 10): cada uno dibuja una frase absurda; los demás inventan el título y hay que
  encontrar el verdadero. El dibujo viaja como trazos y se enseña de uno en uno.

## Ola 2: repaso visual y unificación

Todas las pantallas a 375, 768 y 1440 px, con partidas completas de varios móviles, y los arreglos.

## Puerta

CI en verde (auditoría, tipos, lint, pruebas y compilación), partida completa de cada juego y capturas.
Javi ya ha dado el OK para fusionar a `master` y desplegar (25-dic-2026).
