import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const UNDERCOVER_ID = 'undercover';

/** Setting ids, and the one choice that is not a number. `rulesFrom` reads them. */
export const SETTING = {
    impostors: 'impostors',
    mrWhite: 'mrWhite',
    openVote: 'openVote',
} as const;
export const AUTO = 'auto';

export const undercoverManifest: GameManifest = {
    id: UNDERCOVER_ID,
    name: 'Impostor',
    tagline:
        'Ni siquiera tú sabes si eres el impostor. Todos recibís una palabra: la tuya puede ser la buena… o la parecida.',
    emoji: '🎭',
    accent: 'emerald',
    minPlayers: 3,
    maxPlayers: 12,
    players: '3–12',
    duration: '15 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Tu móvil te da una palabra. Casi todos tenéis la misma; los impostores, una parecida. Nadie te dice cuál es la tuya.',
        'Por turnos, describe tu palabra en alto con UNA sola palabra. Ni tan clara que la regales ni tan vaga que parezcas impostor.',
        'Debatid y votad en el móvil a quién echar. Si hay empate, se vota otra vez entre los empatados.',
        'Ganan los civiles si echan a todos los impostores (2 puntos cada uno). Ganan los impostores si llegan a ser tantos como los civiles (4 puntos).',
        'Mr. White no tiene palabra. Si lo echáis, puede ganar él solo adivinando la de los civiles (5 puntos).',
    ],
    settings: [
        {
            id: SETTING.impostors,
            label: 'Impostores',
            hint: 'En automático hay 1, o 2 si sois 7 o más. Los civiles siempre son mayoría.',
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
            id: SETTING.mrWhite,
            label: 'Mr. White',
            hint: 'Alguien se queda sin palabra y tiene que disimular. Desde 5 jugadores.',
            kind: 'toggle',
            default: false,
        },
        {
            id: SETTING.openVote,
            label: 'Voto a la vista',
            hint: 'Se ve quién vota a quién. Si no, solo cuántos votos lleva cada uno.',
            kind: 'toggle',
            default: false,
        },
    ],
    packs: [
        { id: 'clasicos', label: 'Clásicos', hint: 'Un poco de todo' },
        { id: 'comida', label: 'Comida y bebida', hint: 'De la barra del bar al postre' },
        { id: 'naturaleza', label: 'Animales y naturaleza', hint: 'Bichos, plantas y paisajes' },
        { id: 'casa', label: 'En casa', hint: 'Lo que usas cada día' },
        { id: 'lugares', label: 'Lugares y viajes', hint: 'Del pueblo a Nueva York' },
        { id: 'ocio', label: 'Ocio y deporte', hint: 'Juegos, música y pantallas' },
        { id: 'gente', label: 'Gente y oficios', hint: 'Profesiones, familia y personajes' },
        { id: 'picante', label: 'Con picante', hint: 'Amor, ligues y fiestas. Para adultos' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateUndercoverPayload = validateLivePayload;
