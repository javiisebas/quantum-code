import { accentOf } from '../_shared/accents';
import { werewolfManifest } from './manifest';
import { type Role, ROLES } from './roles';

export const acc = accentOf(werewolfManifest.accent);

/** «🐺 Lobo». */
export const cardLabel = (role: Role): string => `${ROLES[role].emoji} ${ROLES[role].label}`;
