import { validateLivePayload } from '../_shared/live/live-session';
import type { GameManifest } from '../types';

export const GARABATO_ID = 'garabato';

/** Setting ids, and the choice that is not a number. `rulesFrom` reads them. */
export const SETTING = { drawTime: 'drawTime', rounds: 'rounds' } as const;
export const AUTO = 'auto';

export const garabatoManifest: GameManifest = {
    id: GARABATO_ID,
    name: 'Garabato',
    tagline: 'Dibuja una frase absurda y cuela un título falso en los dibujos de los demás.',
    emoji: '✏️',
    accent: 'fuchsia',
    minPlayers: 3,
    maxPlayers: 10,
    players: '3–10',
    duration: '20 min',
    secrecy: 'per-player',
    needsSharedScreen: false,
    howTo: [
        'Cada uno recibe en su móvil una frase absurda y la dibuja con el dedo, como pueda. Sin letras ni números.',
        'Los dibujos salen de uno en uno. Invéntate un título que pueda pasar por el verdadero.',
        'Vota cuál es el de verdad y regala un corazón al que más gracia te haga.',
        'Ganas 3 puntos si aciertas, 2 por cada persona que pica con tu título y 1 por cada corazón.',
        'Quien dibuja gana 2 por cada persona que encuentra su título de verdad.',
    ],
    settings: [
        {
            id: SETTING.drawTime,
            label: 'Tiempo para dibujar',
            kind: 'choice',
            options: [
                { value: '60', label: '60 s' },
                { value: '90', label: '90 s' },
                { value: '120', label: '120 s' },
            ],
            default: '90',
        },
        {
            id: SETTING.rounds,
            label: 'Dibujos por persona',
            hint: 'En automático: 2 si sois 4 o menos, 1 si sois más.',
            kind: 'choice',
            options: [
                { value: AUTO, label: 'Auto' },
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
            ],
            default: AUTO,
        },
    ],
    packs: [
        { id: 'surtido', label: 'Surtido', hint: 'De todo un poco' },
        { id: 'bichos', label: 'Bichos', hint: 'Animales con vida propia' },
        { id: 'oficios', label: 'Oficios', hint: 'Gente que trabaja, más o menos' },
        { id: 'comida', label: 'Comida', hint: 'Alimentos con sentimientos' },
        { id: 'leyendas', label: 'Monstruos y leyendas', hint: 'Dráculas con recados' },
        { id: 'historia', label: 'Otras épocas', hint: 'De las cavernas al futuro' },
        { id: 'casa', label: 'Casa y barrio', hint: 'Vecinos, trastos y familia' },
        { id: 'picante', label: 'Subidito', hint: 'Para mayores, con buen gusto' },
    ],
};

/** Live game: the room payload is the shared minimal `{ kind: 'live' }` marker. */
export const validateGarabatoPayload = validateLivePayload;
