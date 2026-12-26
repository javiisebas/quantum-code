import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const BOMBA_ID = 'bomba';

/** Setting ids. `rulesFrom` reads them. */
export const SETTING = {
    mode: 'mode',
    goal: 'goal',
    lives: 'lives',
    rounds: 'rounds',
    fuse: 'fuse',
    veto: 'veto',
} as const;

export const bombaManifest: GameManifest = {
    id: BOMBA_ID,
    name: 'La Bomba',
    tagline: 'Di algo que valga y pásala rápido. A quien le explote, le duele.',
    emoji: '💣',
    accent: 'orange',
    minPlayers: 3,
    maxPlayers: 12,
    players: '3–12',
    duration: '10 min',
    secrecy: 'per-player',
    // Every phone shows the category, who holds the bomb and its own button.
    needsSharedScreen: false,
    howTo: [
        'Sale una categoría y alguien tiene la bomba. Si es tu turno, di en voz alta algo que encaje y pulsa «¡Pasar!».',
        'En modo Sílaba hay que decir una palabra que empiece por la sílaba, termine en ella o la lleve dentro.',
        'No vale repetir. Si alguien cuela una mala, pulsad «No vale»: si lo hace más de la mitad en tres segundos, la bomba vuelve.',
        'La mecha es secreta y el tictac engaña: no dice cuánto queda.',
        'A vidas, gana la última persona en pie. A rondas, quien menos bombazos se lleve.',
    ],
    settings: [
        {
            id: SETTING.mode,
            label: 'Qué hay que decir',
            hint: 'Algo de una categoría, una palabra con una sílaba o lo que toque.',
            kind: 'choice',
            options: [
                { value: 'classic', label: 'Clásica' },
                { value: 'syllable', label: 'Sílaba' },
                { value: 'mix', label: 'Mezcla' },
            ],
            default: 'classic',
        },
        {
            id: SETTING.goal,
            label: 'Se juega a',
            hint: 'Vidas: gana quien quede en pie. Rondas: gana quien menos explote.',
            kind: 'choice',
            options: [
                { value: 'lives', label: 'Vidas' },
                { value: 'rounds', label: 'Rondas' },
            ],
            default: 'lives',
        },
        {
            id: SETTING.lives,
            label: 'Vidas por cabeza',
            hint: 'Si jugáis a vidas.',
            kind: 'choice',
            options: [
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
            ],
            default: '2',
        },
        {
            id: SETTING.rounds,
            label: 'Número de rondas',
            hint: 'Si jugáis a rondas.',
            kind: 'choice',
            options: [
                { value: '5', label: '5' },
                { value: '8', label: '8' },
                { value: '12', label: '12' },
            ],
            default: '8',
        },
        {
            id: SETTING.fuse,
            label: 'Mecha',
            hint: 'Cuánto puede tardar en explotar, más o menos.',
            kind: 'choice',
            options: [
                { value: 'short', label: 'Corta' },
                { value: 'normal', label: 'Normal' },
                { value: 'long', label: 'Larga' },
            ],
            default: 'normal',
        },
        {
            id: SETTING.veto,
            label: 'Botón «No vale»',
            hint: 'La mayoría puede devolver la bomba a quien haya dicho una tontería.',
            kind: 'toggle',
            default: true,
        },
    ],
    packs: [
        { id: 'clasicas', label: 'Clásicas', hint: 'Las de toda la vida' },
        { id: 'comida', label: 'Comida y bebida', hint: 'Mejor con el estómago lleno' },
        { id: 'casa', label: 'En casa y en la calle', hint: 'Cosas que hay en los sitios' },
        { id: 'cultura', label: 'Pantallas y famoseo', hint: 'Cine, series, música y deporte' },
        {
            id: 'rapidas',
            label: 'Con los cinco sentidos',
            hint: 'Colores, formas, ruidos y olores',
        },
        { id: 'excusas', label: 'Excusas y frases', hint: 'Aquí se improvisa' },
        { id: 'viajes', label: 'De viaje', hint: 'Mapas, maletas y vacaciones' },
        { id: 'picantes', label: 'Picantes', hint: 'Ligues y parejas, para mayores' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateBombaPayload = validateLivePayload;
