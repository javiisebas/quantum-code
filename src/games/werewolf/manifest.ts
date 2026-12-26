import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const WEREWOLF_ID = 'werewolf';

/** Setting ids. `rulesFrom` reads them. */
export const SETTING = {
    wolves: 'wolves',
    seer: 'seer',
    witch: 'witch',
    hunter: 'hunter',
    cupid: 'cupid',
    debate: 'debate',
    firstNight: 'firstNight',
    tie: 'tie',
    reveal: 'reveal',
    voice: 'voice',
} as const;
export const AUTO = 'auto';
export const OFF = 'off';

export const werewolfManifest: GameManifest = {
    id: WEREWOLF_ID,
    name: 'Hombres Lobo',
    tagline: 'El pueblo duerme, los lobos no. Narra la app, así que jugáis todos.',
    emoji: '🐺',
    accent: 'amber',
    minPlayers: 5,
    maxPlayers: 18,
    players: '5–18',
    duration: '25 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Cada móvil recibe una carta secreta: lobo, aldeano o un personaje con poderes. Nadie narra: lo hace la app.',
        'De noche, todos tocáis el móvil a la vez. Los lobos eligen presa, los poderes actúan y el resto responde a una pregunta.',
        'Por la mañana se sabe quién falta. Debatid, acusad y mentid sin despeinaros.',
        'Votad en el móvil. Quien tenga más votos sale del pueblo; si gana el voto en blanco, no sale nadie.',
        'Gana el pueblo si no queda ningún lobo. Ganan los lobos si llegan a ser la mitad. Y si Cupido une a un lobo con alguien del pueblo, esos dos ganan juntos si se quedan solos.',
    ],
    settings: [
        {
            id: SETTING.wolves,
            label: 'Lobos',
            hint: 'En automático: 1 hasta 6 jugadores, 2 desde 7, 3 desde 12 y 4 desde 17. Nunca más de un tercio.',
            kind: 'choice',
            options: [
                { value: AUTO, label: 'Auto' },
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
                { value: '4', label: '4' },
            ],
            default: AUTO,
        },
        {
            id: SETTING.seer,
            label: 'Vidente',
            hint: 'Cada noche ve la carta de alguien.',
            kind: 'toggle',
            default: true,
        },
        {
            id: SETTING.witch,
            label: 'Bruja',
            hint: 'Una poción para salvar y otra para lo contrario. Desde 6 jugadores.',
            kind: 'toggle',
            default: true,
        },
        {
            id: SETTING.hunter,
            label: 'Cazador',
            hint: 'Si cae, se lleva a alguien por delante. Desde 7 jugadores.',
            kind: 'toggle',
            default: true,
        },
        {
            id: SETTING.cupid,
            label: 'Cupido',
            hint: 'La primera noche une a dos personas. Desde 8 jugadores.',
            kind: 'toggle',
            default: true,
        },
        {
            id: SETTING.debate,
            label: 'Tiempo de debate',
            hint: 'Si más de la mitad quiere votar antes, se vota.',
            kind: 'choice',
            options: [
                { value: OFF, label: 'Sin límite' },
                { value: '120', label: '2 min' },
                { value: '180', label: '3 min' },
                { value: '300', label: '5 min' },
            ],
            default: '180',
        },
        {
            id: SETTING.firstNight,
            label: 'Primera noche',
            hint: 'En paz, nadie se queda fuera sin haber jugado. En automático: en paz hasta 7 jugadores.',
            kind: 'choice',
            options: [
                { value: AUTO, label: 'Auto' },
                { value: 'calm', label: 'En paz' },
                { value: 'attack', label: 'Con ataque' },
            ],
            default: AUTO,
        },
        {
            id: SETTING.tie,
            label: 'Si hay empate',
            kind: 'choice',
            options: [
                { value: 'runoff', label: 'Se vota otra vez' },
                { value: 'nobody', label: 'No sale nadie' },
            ],
            default: 'runoff',
        },
        {
            id: SETTING.reveal,
            label: 'Enseñar la carta de quien cae',
            hint: 'Sin esto, el pueblo juega a ciegas.',
            kind: 'toggle',
            default: true,
        },
        {
            id: SETTING.voice,
            label: 'Narrador con voz',
            hint: 'Lee la historia en alto en este dispositivo.',
            kind: 'toggle',
            default: true,
        },
    ],
    packs: [
        { id: 'sospechas', label: 'Sospechas', hint: 'Preguntas de noche para abrir el debate' },
        { id: 'convivencia', label: 'Convivencia', hint: 'Manías, despistes y grupos de chat' },
        { id: 'aventuras', label: 'Aventuras', hint: 'Zombis, atracos e islas desiertas' },
        {
            id: 'picante',
            label: 'Con picante (adultos)',
            hint: 'Ligues, citas y mensajes a deshora',
        },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateWerewolfPayload = validateLivePayload;
