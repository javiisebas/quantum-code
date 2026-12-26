import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const SIN_DECIRLO_ID = 'sin-decirlo';

/** Setting ids, and the choices that are not a plain number. `rulesFrom` reads them. */
export const SETTING = {
    seconds: 'seconds',
    goal: 'goal',
    passes: 'passes',
    forbidden: 'forbidden',
} as const;
export const AUTO = 'auto';
export const FREE = 'free';
export const GOAL_ROUNDS = 'rounds-';
export const GOAL_POINTS = 'points-';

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
        'Describe en alto la palabra de tu móvil sin decirla y sin usar las prohibidas. Tampoco valen gestos, traducciones ni palabras de la misma familia.',
        'Tu equipo grita lo que se le ocurra. Cada acierto es un punto, y sale otra palabra.',
        'El equipo rival ve la carta en su móvil: si se te escapa una prohibida, pulsa «¡Alto!» y perdéis un punto. De cero no se baja.',
        'Al acabar el tiempo repasáis las cartas, corregís lo que no cuadre y le toca al otro equipo.',
    ],
    settings: [
        {
            id: SETTING.seconds,
            label: 'Tiempo por turno',
            kind: 'choice',
            options: [
                { value: '45', label: '45 s' },
                { value: '60', label: '60 s' },
                { value: '90', label: '90 s' },
            ],
            default: '60',
        },
        {
            id: SETTING.goal,
            label: 'Se juega a',
            hint: 'En automático describís todos al menos una vez. Si empatáis, una ronda más.',
            kind: 'choice',
            options: [
                { value: AUTO, label: 'Auto' },
                { value: `${GOAL_ROUNDS}3`, label: '3 rondas' },
                { value: `${GOAL_ROUNDS}5`, label: '5 rondas' },
                { value: `${GOAL_POINTS}20`, label: '20 puntos' },
                { value: `${GOAL_POINTS}30`, label: '30 puntos' },
            ],
            default: AUTO,
        },
        {
            id: SETTING.passes,
            label: 'Pasar palabra',
            hint: 'Cuántas veces en cada turno.',
            kind: 'choice',
            options: [
                { value: FREE, label: 'Sin límite' },
                { value: '3', label: '3 veces' },
                { value: '1', label: '1 vez' },
            ],
            default: '3',
        },
        {
            id: SETTING.forbidden,
            label: 'Palabras prohibidas',
            hint: 'Con 3 es más fácil: ideal para jugar con peques.',
            kind: 'choice',
            options: [
                { value: '3', label: '3' },
                { value: '5', label: '5' },
            ],
            default: '5',
        },
    ],
    packs: [
        { id: 'clasicos', label: 'De todo un poco', hint: 'Para empezar con buen pie' },
        { id: 'comida', label: 'Comida y bebida', hint: 'Jugad cenados' },
        { id: 'casa', label: 'Por casa', hint: 'Trastos, ropa y cachivaches' },
        { id: 'mundo', label: 'Mundo y bichos', hint: 'Sitios, viajes y animales' },
        { id: 'cultura', label: 'Pantallas y cultura', hint: 'Pelis, música, arte y deporte' },
        { id: 'gente', label: 'Gente y líos', hint: 'Familia, trabajo y fiestas' },
        { id: 'adultos', label: 'Solo adultos', hint: 'Subido de tono, sin pasarse' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateSinDecirloPayload = validateLivePayload;
