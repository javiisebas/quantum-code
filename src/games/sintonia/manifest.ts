import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const SINTONIA_ID = 'sintonia';

/** Setting ids, and the two choices that are not a number. `rulesFrom` reads them. */
export const SETTING = {
    winningScore: 'winningScore',
    soloRounds: 'soloRounds',
    guessTimer: 'guessTimer',
} as const;
export const AUTO = 'auto';
export const OFF = 'off';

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
        'Por equipos (desde 4): cuenta la aguja del medio de tu equipo, y el rival gana 1 punto si acierta a qué lado está el blanco. Gana quien llegue antes a la meta.',
        'Cada uno a lo suyo: todos apuntáis en secreto y el psíquico se lleva la media de la mesa.',
    ],
    settings: [
        {
            id: SETTING.winningScore,
            label: 'Puntos para ganar',
            hint: 'Por equipos.',
            kind: 'choice',
            options: [
                { value: '5', label: '5' },
                { value: '10', label: '10' },
                { value: '15', label: '15' },
            ],
            default: '10',
        },
        {
            id: SETTING.soloRounds,
            label: 'Pistas por jugador',
            hint: 'Cada uno a lo suyo. En automático: 2 si sois 4 o menos, 1 si sois más.',
            kind: 'choice',
            options: [
                { value: AUTO, label: 'Auto' },
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
            ],
            default: AUTO,
        },
        {
            id: SETTING.guessTimer,
            label: 'Tiempo para apuntar',
            hint: 'Mete prisa, pero no corta a nadie.',
            kind: 'choice',
            options: [
                { value: OFF, label: 'Sin límite' },
                { value: '30', label: '30 s' },
                { value: '60', label: '60 s' },
                { value: '90', label: '90 s' },
            ],
            default: OFF,
        },
    ],
    packs: [
        { id: 'esenciales', label: 'Esenciales', hint: 'De todo un poco' },
        { id: 'gente', label: 'Gente', hint: 'Citas, amigos, familia y vecinos' },
        { id: 'comida', label: 'Comida y bebida', hint: 'De la tapa al postre' },
        { id: 'cultura', label: 'Pantallas y cultura', hint: 'Pelis, series, música y famosos' },
        { id: 'dia_a_dia', label: 'Día a día', hint: 'Casa, trabajo, dinero y trastos' },
        { id: 'dilemas', label: 'Dilemas', hint: 'Lo que está bien, mal y regular' },
        { id: 'raras', label: 'Rarezas', hint: 'Para mesas con imaginación' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateSintoniaPayload = validateLivePayload;
