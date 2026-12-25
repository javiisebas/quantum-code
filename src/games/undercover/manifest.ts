import type { GameManifest } from '../types';
import { MAX_WORD_LENGTH } from './domain';

export const UNDERCOVER_ID = 'undercover';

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
    duration: '10 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Tu móvil te da una palabra, pero nunca te dice si eres impostor.',
        'Casi todos compartís la misma; los impostores tienen una parecida.',
        'Por turnos, describe tu palabra en alto con UNA sola palabra.',
        'No seas tan obvio que la delates, ni tan vago que parezcas impostor.',
        'Debatid, votad a quién echar y ganaréis si caen los impostores.',
    ],
    settings: [
        {
            id: 'impostors',
            label: 'Impostores',
            hint: 'En automático hay 1, o 2 si sois 7 o más. Los civiles siempre son mayoría.',
            kind: 'choice',
            options: [
                { value: 'auto', label: 'Auto' },
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
            ],
            default: 'auto',
        },
        {
            id: 'mrWhite',
            label: 'Mr. White',
            hint: 'Alguien se queda sin palabra y tiene que disimular. Desde 5 jugadores.',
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

const MAX_SEATS = 20;

/** Validate an Undercover payload: `{ wordBySeat[], undercoverSeats[], mrWhiteSeat? }`. */
export const validateUndercoverPayload = (payload: unknown): boolean => {
    if (typeof payload !== 'object' || payload === null) return false;
    const { wordBySeat, undercoverSeats, mrWhiteSeat } = payload as {
        wordBySeat?: unknown;
        undercoverSeats?: unknown;
        mrWhiteSeat?: unknown;
    };
    if (!Array.isArray(wordBySeat) || wordBySeat.length < 1 || wordBySeat.length > MAX_SEATS) {
        return false;
    }
    const isSeat = (value: unknown): boolean =>
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= wordBySeat.length;

    // Mr. White's seat is the only one allowed to be blank, and it has to be.
    if (mrWhiteSeat !== undefined && !isSeat(mrWhiteSeat)) return false;
    const everySeatIsDealt = wordBySeat.every((word: unknown, i) =>
        i + 1 === mrWhiteSeat
            ? word === ''
            : typeof word === 'string' && word.length > 0 && word.length <= MAX_WORD_LENGTH,
    );

    return (
        everySeatIsDealt &&
        Array.isArray(undercoverSeats) &&
        undercoverSeats.length >= 1 &&
        undercoverSeats.length <= wordBySeat.length &&
        undercoverSeats.every((seat: unknown) => isSeat(seat) && seat !== mrWhiteSeat)
    );
};
