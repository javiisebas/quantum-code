import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const SINTONIA_ID = 'sintonia';

export const sintoniaManifest: GameManifest = {
    id: SINTONIA_ID,
    name: 'Sintonía',
    tagline: 'Dos extremos, un blanco oculto y una sola pista. ¿Estáis en la misma onda?',
    emoji: '📡',
    accent: 'cyan',
    minPlayers: 3,
    maxPlayers: 10,
    players: '3–10',
    duration: '15 min',
    secrecy: 'per-player',
    // Every needle lives on a phone, so the board is a nicety and not an instrument.
    needsSharedScreen: false,
    howTo: [
        'En cada turno, un jugador es el psíquico: elige una carta con dos extremos y ve en su móvil dónde está el blanco.',
        'Da UNA pista que caiga justo ahí. Sin números y sin usar las palabras de la carta.',
        'Los demás mueven la aguja en su móvil y la fijan. Cuanto más cerca del blanco, más puntos: 4, 3 o 2.',
        'Por equipos (desde 4): cuenta la aguja del medio de tu equipo, y el rival gana 1 punto si acierta a qué lado está el blanco. Gana quien llegue a 10.',
        'Cada uno a lo suyo: todos apuntáis en secreto y el psíquico se lleva la media de la mesa.',
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateSintoniaPayload = validateLivePayload;
