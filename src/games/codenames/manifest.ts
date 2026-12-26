import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

/** Stable id: also the Redis namespace and the `/host/codenames` URL segment. */
export const CODENAMES_ID = 'codenames';

/** Setting ids, and the two choices that are not a number. `rulesFrom` reads them. */
export const SETTING = { length: 'length', clock: 'clock' } as const;
export const SHORT = 'short';
export const OFF = 'off';

export const codenamesManifest: GameManifest = {
    id: CODENAMES_ID,
    name: 'Código Secreto',
    tagline: 'Encuentra las palabras de tu equipo antes que el rival, y nunca toques al asesino.',
    emoji: '🔤',
    accent: 'purple',
    minPlayers: 4,
    maxPlayers: 12,
    players: '4–12',
    duration: '15 min',
    secrecy: 'per-player',
    // The 25-word board is where both teams look, argue and point.
    needsSharedScreen: true,
    howTo: [
        'Dos equipos, rojo y azul, y un jefe de espías en cada uno. Solo los jefes ven en su móvil de qué color es cada palabra.',
        'Por turnos, cada jefe da una pista: una palabra y cuántas cartas toca. «Mar, 3» son tres cartas que tienen que ver con el mar.',
        'Su equipo señala en el móvil y destapa de una en una. Tenéis un intento más que el número de la pista.',
        'Si la carta es vuestra, seguís. Si es neutral o del rival, cambia el turno.',
        'Gana quien destape antes todas sus palabras. Quien toque al asesino pierde en el acto.',
    ],
    settings: [
        {
            id: SETTING.length,
            label: 'Partida',
            hint: 'Palabras de cada equipo. Quien empieza tiene una más.',
            kind: 'choice',
            options: [
                { value: SHORT, label: 'Rápida: 7 y 6' },
                { value: 'classic', label: 'Clásica: 9 y 8' },
            ],
            default: 'classic',
        },
        {
            id: SETTING.clock,
            label: 'Reloj',
            hint: 'Para dar la pista y para adivinar. Mete prisa, pero no corta a nadie.',
            kind: 'choice',
            options: [
                { value: OFF, label: 'Sin reloj' },
                { value: '60', label: '60 s' },
                { value: '90', label: '90 s' },
                { value: '120', label: '120 s' },
            ],
            default: OFF,
        },
    ],
    packs: [
        { id: 'clasico', label: 'Clásico', hint: 'Palabras con doble sentido, como manda la caja' },
        { id: 'comida', label: 'Comida y bebida', hint: 'Del aperitivo a la sobremesa' },
        { id: 'pantallas', label: 'Pantallas y música', hint: 'Cine, series, juegos y conciertos' },
        { id: 'viajes', label: 'De viaje', hint: 'Sitios, maletas y aeropuertos' },
        { id: 'casa', label: 'Casa y curro', hint: 'Trastos, oficina y cole' },
        { id: 'naturaleza', label: 'Bichos y campo', hint: 'Animales, plantas y mal tiempo' },
        { id: 'historias', label: 'Leyendas', hint: 'Mitos, cuentos, historia y misterio' },
        { id: 'picante', label: 'Noche adulta (+18)', hint: 'Ligues, copas y sábanas' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateCodenamesPayload = validateLivePayload;
