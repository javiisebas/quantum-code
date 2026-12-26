import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const CHISPAS_ID = 'chispas';

/** Setting ids, and the one choice that is not a number. `rulesFrom` reads them. */
export const SETTING = { rounds: 'rounds', clock: 'clock' } as const;
export const OFF = 'off';

/** Where a prompt takes the name of somebody at the table. */
export const PLAYER_SLOT = '{jugador}';

export const chispasManifest: GameManifest = {
    id: CHISPAS_ID,
    name: 'Chispas',
    tagline: 'Un reto, una frase y a votar la más graciosa. Aquí se viene a hacer reír.',
    emoji: '⚡',
    accent: 'yellow',
    minPlayers: 3,
    maxPlayers: 10,
    players: '3–10',
    duration: '15 min',
    secrecy: 'per-player',
    // Prompts, answers, votes and results all reach the phones; the board only makes them bigger.
    needsSharedScreen: false,
    howTo: [
        'Sale un reto para todos. Escribe en tu móvil la respuesta más graciosa que se te ocurra.',
        'Votad sin saber de quién es cada una. La tuya no te sale. Si sois 6 o más, eliges dos: la primera vale 2 votos y la segunda, 1.',
        'Cada voto son 100 puntos. Si dos escribís lo mismo, os repartís los puntos.',
        '¡Chispazo! Desde 4 jugadores, si todos los demás prefieren la tuya, te llevas 200 más.',
        'La última ronda vale el doble, así que nadie está perdido.',
    ],
    settings: [
        {
            id: SETTING.rounds,
            label: 'Rondas',
            hint: 'La última vale el doble.',
            kind: 'choice',
            options: [
                { value: '3', label: '3' },
                { value: '5', label: '5' },
                { value: '7', label: '7' },
            ],
            default: '5',
        },
        {
            id: SETTING.clock,
            label: 'Tiempo para escribir',
            hint: 'Al acabar, cuenta lo que hayáis escrito. Para votar hay 45 s.',
            kind: 'choice',
            options: [
                { value: '45', label: '45 s' },
                { value: '60', label: '60 s' },
                { value: '90', label: '90 s' },
                { value: OFF, label: 'Sin límite' },
            ],
            default: '90',
        },
    ],
    packs: [
        { id: 'clasicas', label: 'Clásicas', hint: 'De todo un poco' },
        { id: 'vosotros', label: 'Sobre vosotros', hint: 'Con vuestros nombres dentro' },
        { id: 'trabajo', label: 'Trabajo', hint: 'Jefes, reuniones y cafés' },
        { id: 'familia', label: 'Familia', hint: 'Madres, cuñados y sobremesas' },
        { id: 'pantallas', label: 'Móviles y pantallas', hint: 'Grupos, apps y contraseñas' },
        { id: 'absurdas', label: 'Absurdas', hint: 'Cuanto menos sentido, mejor' },
        { id: 'picante', label: 'Con picante', hint: 'Ligues y sábanas. Para adultos' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateChispasPayload = validateLivePayload;
