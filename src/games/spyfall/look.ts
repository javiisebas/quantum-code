import { accentOf } from '../_shared/accents';
import type { SpyfallState } from './domain';
import { spyfallManifest } from './manifest';

export const acc = accentOf(spyfallManifest.accent);

export const nameOf = ({ players }: Pick<SpyfallState, 'players'>, seat: number): string =>
    players.find((player) => player.seat === seat)?.name ?? '';
