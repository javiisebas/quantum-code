import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const SPYFALL_ID = 'spyfall';

/** Setting ids, and the choice that is not a number. `rulesFrom` reads them. */
export const SETTING = {
    minutes: 'minutes',
    hands: 'hands',
    places: 'places',
    twoSpies: 'twoSpies',
} as const;
export const OFF = 'off';

export const spyfallManifest: GameManifest = {
    id: SPYFALL_ID,
    name: '¿Dónde está el espía?',
    tagline:
        'Todos conocen el lugar… menos el espía. Descúbrelo antes de que adivine dónde estáis.',
    emoji: '🕵️‍♂️',
    accent: 'rose',
    minPlayers: 3,
    maxPlayers: 12,
    players: '3–12',
    duration: '10 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Tu móvil te dice dónde estáis y qué pintas tú allí… salvo si eres el espía, que no sabe nada.',
        'Quien empieza pregunta a quien quiera. Quien responde hace la siguiente pregunta, pero no a quien le acaba de preguntar.',
        'Responde para que vean que sabes dónde estás, sin regalarle el lugar al espía.',
        '¿Sospechas? Pulsa «Acusar»: solo puedes una vez por ronda. El reloj se para y hace falta que todos los demás digan que sí. Ojo: si condenáis a un inocente, gana el espía.',
        'El espía puede parar el reloj con «Sé dónde estamos» y jugárselo todo a un lugar.',
        'Si se acaba el tiempo, votáis todos a la vez. Con un empate, el espía se escapa.',
        'Puntos. La mesa: 1 cada uno, y 2 quien acusó bien. El espía: 2 si se escapa, 4 si acierta el lugar o cae un inocente.',
    ],
    settings: [
        {
            id: SETTING.minutes,
            label: 'Tiempo por ronda',
            hint: 'Sin reloj, el anfitrión decide cuándo se vota.',
            kind: 'choice',
            options: [
                { value: '5', label: '5 min' },
                { value: '8', label: '8 min' },
                { value: '10', label: '10 min' },
                { value: '12', label: '12 min' },
                { value: OFF, label: 'Sin reloj' },
            ],
            default: '8',
        },
        {
            id: SETTING.hands,
            label: 'Rondas',
            hint: 'En cada una cambian el lugar y el espía.',
            kind: 'choice',
            options: [
                { value: '1', label: '1' },
                { value: '3', label: '3' },
                { value: '5', label: '5' },
                { value: OFF, label: 'Sin límite' },
            ],
            default: '3',
        },
        {
            id: SETTING.places,
            label: 'Lugares posibles',
            hint: 'Cuantos menos, más fácil lo tiene el espía.',
            kind: 'choice',
            options: [
                { value: '16', label: '16' },
                { value: '24', label: '24' },
                { value: '30', label: '30' },
            ],
            default: '24',
        },
        {
            id: SETTING.twoSpies,
            label: 'Dos espías si sois 8 o más',
            hint: 'No se conocen, pero ganan o pierden juntos.',
            kind: 'toggle',
            default: true,
        },
    ],
    packs: [
        { id: 'clasicos', label: 'Clásicos', hint: 'Los sitios de siempre' },
        { id: 'espana', label: 'Muy de aquí', hint: 'Del chiringuito a la junta de vecinos' },
        { id: 'viajes', label: 'Viajes', hint: 'Con pasaporte o con tienda de campaña' },
        { id: 'fantasia', label: 'Fantasía y cine', hint: 'Dragones, zombis y villanos' },
        { id: 'noche', label: 'Noche loca', hint: 'Para adultos con sentido del humor' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateSpyfallPayload = validateLivePayload;
