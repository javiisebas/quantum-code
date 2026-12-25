import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const SIN_DECIRLO_ID = 'sin-decirlo';

export const sinDecirloManifest: GameManifest = {
    id: SIN_DECIRLO_ID,
    name: 'Sin decirlo',
    tagline: 'Que tu equipo acierte la palabra sin que digas las prohibidas. Y rápido.',
    emoji: '🤐',
    accent: 'teal',
    minPlayers: 4,
    maxPlayers: 12,
    players: '4–12',
    duration: '20 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Os repartís en dos equipos y os turnáis para describir.',
        'Describe en alto la palabra de tu móvil sin decirla y sin usar las prohibidas.',
        'Tu equipo la dice en voz alta. Cada acierto es un punto, y pasas a la siguiente.',
        'El equipo rival ve las prohibidas en su móvil y te avisa si se te escapa una.',
        'Cuando se acaba el tiempo, le toca al otro equipo.',
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateSinDecirloPayload = validateLivePayload;
