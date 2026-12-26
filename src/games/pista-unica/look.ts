import { accentOf } from '../_shared/accents';
import type { LivePlayer } from '../_shared/live/live-session';
import type { Outcome } from './domain';
import { pistaUnicaManifest } from './manifest';

export const acc = accentOf(pistaUnicaManifest.accent);

export const nameOf = (players: LivePlayer[], seat: number): string =>
    players.find((player) => player.seat === seat)?.name ?? '';

export const OUTCOME_LOOK: Record<Outcome, { icon: string; spoken: string; title: string }> = {
    hit: { icon: '✅', spoken: 'acierto', title: '¡Acierto!' },
    miss: { icon: '❌', spoken: 'fallo', title: 'No era esa' },
    pass: { icon: '⏭️', spoken: 'pasada', title: 'Pasa palabra' },
    blank: { icon: '💥', spoken: 'todas las pistas anuladas', title: 'Os habéis anulado todos' },
};

export const cancelledLabel = (count: number): string =>
    count === 0
        ? 'Ninguna repetida'
        : count === 1
          ? 'Una pista anulada'
          : `${count} pistas anuladas`;

const TIPS = [
    'Mira al techo con cara de interesante.',
    'Prohibido leer labios. Y teclados.',
    'Si alguien se ríe solo, apúntatelo: es una pista.',
    'Ve calentando la intuición.',
];
/** For the first card, when there is no previous one to talk about. */
export const tipFor = (seat: number): string => TIPS[seat % TIPS.length];
