import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const PISTA_UNICA_ID = 'pista-unica';

export const pistaUnicaManifest: GameManifest = {
    id: PISTA_UNICA_ID,
    name: 'Pista única',
    tagline: 'Una palabra, un adivino y vuestras pistas. Si dos coinciden, se anulan.',
    emoji: '💡',
    accent: 'blue',
    minPlayers: 3,
    maxPlayers: 10,
    players: '3–10',
    duration: '20 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'En cada ronda, un jugador adivina y los demás ven la palabra en su móvil.',
        'Escribe una pista de una sola palabra, sin enseñársela a nadie.',
        'Las pistas repetidas se anulan antes de que las vea quien adivina: busca algo que no se le ocurra a otro.',
        'Con las que quedan, quien adivina tiene un solo intento, o puede pasar.',
        'Jugáis todos juntos: sumad tantos aciertos como podáis.',
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validatePistaUnicaPayload = validateLivePayload;
