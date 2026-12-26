import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const CAMALEON_ID = 'camaleon';

/** Setting ids and the choices that are not a number. `rulesFrom` reads them. */
export const SETTING = {
    clueMode: 'clueMode',
    themePick: 'themePick',
    voteTimer: 'voteTimer',
    target: 'target',
} as const;
export const CLUE_MODE = { aloud: 'aloud', typed: 'typed' } as const;
export const THEME_PICK = { player: 'player', random: 'random' } as const;
export const OFF = 'off';

export const camaleonManifest: GameManifest = {
    id: CAMALEON_ID,
    name: 'El Camaleón',
    tagline: 'Todos conocen la palabra… menos el camaleón. Desenmascáralo antes de que se camufle.',
    emoji: '🦎',
    accent: 'lime',
    minPlayers: 3,
    maxPlayers: 12,
    players: '3–12',
    duration: '15 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Hay un tema con 16 palabras a la vista. Tu móvil te dice cuál es la secreta… salvo que seas el camaleón.',
        'Por turnos, cada uno dice UNA palabra que tenga que ver con la secreta. Si te pasas de claro, se la regalas al camaleón.',
        'Debatid y votad. Para pillarlo tiene que ser el más votado sin empates: si hay empate, se libra.',
        'Si lo pilláis, le queda una bala: señalar la palabra secreta en el tablero.',
        'Se libra: 2 puntos para él y 1 para quien lo había votado. Pillado, pero acierta la palabra: 1 para él. Pillado y falla: 2 para cada uno de los demás.',
    ],
    settings: [
        {
            id: SETTING.clueMode,
            label: 'Las palabras se dicen',
            hint: 'Escritas, salen todas a la vez y nadie se copia.',
            kind: 'choice',
            options: [
                { value: CLUE_MODE.aloud, label: 'En voz alta' },
                { value: CLUE_MODE.typed, label: 'Escritas' },
            ],
            default: CLUE_MODE.aloud,
        },
        {
            id: SETTING.themePick,
            label: 'El tema',
            kind: 'choice',
            options: [
                { value: THEME_PICK.player, label: 'Uno elige de dos' },
                { value: THEME_PICK.random, label: 'Al azar' },
            ],
            default: THEME_PICK.player,
        },
        {
            id: SETTING.voteTimer,
            label: 'Tiempo para debatir y votar',
            hint: 'Al acabar, cuentan los votos que haya.',
            kind: 'choice',
            options: [
                { value: OFF, label: 'Sin límite' },
                { value: '60', label: '1 min' },
                { value: '120', label: '2 min' },
                { value: '180', label: '3 min' },
            ],
            default: '120',
        },
        {
            id: SETTING.target,
            label: 'Puntos para ganar',
            kind: 'choice',
            options: [
                { value: '4', label: '4' },
                { value: '6', label: '6' },
                { value: '10', label: '10' },
            ],
            default: '6',
        },
    ],
    packs: [
        { id: 'esenciales', label: 'Esenciales', hint: 'Los que se sabe todo el mundo' },
        { id: 'dia_a_dia', label: 'Día a día', hint: 'Casa, trabajo, calle y papeleo' },
        { id: 'comida', label: 'Comida y bebida', hint: 'No jugar con hambre' },
        { id: 'pantallas', label: 'Pantallas y música', hint: 'Cine, series, juegos y canciones' },
        { id: 'mundo', label: 'Viajes y mundo', hint: 'Sitios, planes e historia' },
        { id: 'fiesta', label: 'Fiesta', hint: 'Bodas, ferias y verbenas' },
        { id: 'mala_idea', label: 'Con mala idea', hint: 'Manías, excusas y cosas pegajosas' },
        { id: 'picante', label: 'Picante (+18)', hint: 'Ligues, citas y mañanas siguientes' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateCamaleonPayload = validateLivePayload;
