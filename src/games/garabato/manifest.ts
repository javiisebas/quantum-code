import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const GARABATO_ID = 'garabato';

export const garabatoManifest: GameManifest = {
    id: GARABATO_ID,
    name: 'Garabato',
    tagline: 'Dibuja una frase absurda y descubre qué título se inventan los demás.',
    emoji: '✏️',
    accent: 'fuchsia',
    minPlayers: 3,
    maxPlayers: 10,
    players: '3–10',
    duration: '20 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Cada uno recibe una frase absurda en su móvil y la dibuja como puede.',
        'Los dibujos salen de uno en uno: invéntate un título que parezca el verdadero.',
        'Vota cuál crees que es el título de verdad.',
        'Sumas puntos si aciertas y si alguien pica con el tuyo. Quien dibuja gana si lo descubren.',
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateGarabatoPayload = validateLivePayload;
