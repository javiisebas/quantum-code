import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const PISTA_UNICA_ID = 'pista-unica';

/** Setting ids and the choices that are not a number. `rulesFrom` reads them. */
export const SETTING = {
    cards: 'cards',
    clueTimer: 'clueTimer',
    wordChoice: 'wordChoice',
} as const;
export const OFF = 'off';
export const RANDOM = 'random';
export const PICK = 'pick';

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
        'En cada carta, uno adivina y los demás ven la palabra en su móvil.',
        'Escribe una pista de una sola palabra, sin enseñársela a nadie. Si sois 3, dos pistas cada uno.',
        'Las pistas que coinciden se anulan antes de que las vea quien adivina: busca algo que no se le ocurra a otro.',
        'Con las que quedan, quien adivina tiene un solo intento. Acertar suma 1; fallar os cuesta también la carta siguiente; pasar no cuesta nada.',
        'Jugáis todos en el mismo equipo: sumad tantos aciertos como podáis.',
    ],
    settings: [
        {
            id: SETTING.cards,
            label: 'Cartas',
            kind: 'choice',
            options: [
                { value: '7', label: '7' },
                { value: '10', label: '10' },
                { value: '13', label: '13' },
            ],
            default: '10',
        },
        {
            id: SETTING.clueTimer,
            label: 'Tiempo para la pista',
            hint: 'Al acabar se juega con las pistas que haya.',
            kind: 'choice',
            options: [
                { value: OFF, label: 'Sin límite' },
                { value: '45', label: '45 s' },
                { value: '60', label: '60 s' },
                { value: '90', label: '90 s' },
            ],
            default: '60',
        },
        {
            id: SETTING.wordChoice,
            label: 'La palabra',
            hint: 'Entre tres: la elige uno de los que dan pistas.',
            kind: 'choice',
            options: [
                { value: RANDOM, label: 'Al azar' },
                { value: PICK, label: 'Entre tres' },
            ],
            default: RANDOM,
        },
    ],
    packs: [
        { id: 'esenciales', label: 'Esenciales', hint: 'Palabras con mil caminos' },
        { id: 'comida', label: 'Comida y bebida', hint: 'Mejor con algo de picar' },
        { id: 'naturaleza', label: 'Bichos y naturaleza', hint: 'De la hormiga al huracán' },
        { id: 'trastos', label: 'Trastos', hint: 'Lo que hay por casa' },
        { id: 'lugares', label: 'Lugares y viajes', hint: 'Del pasillo a la Antártida' },
        { id: 'gente', label: 'Gente y personajes', hint: 'Oficios, cuentos y familia' },
        { id: 'planes', label: 'Planes y fiestas', hint: 'Juegos, música y deporte' },
        { id: 'valientes', label: 'Para valientes', hint: 'Lo que no se puede tocar' },
        { id: 'adultos', label: 'Solo adultos', hint: 'Subidas de tono, sin pasarse' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validatePistaUnicaPayload = validateLivePayload;
