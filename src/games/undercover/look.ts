import { accentOf } from '../_shared/accents';
import type { Role, Winner } from './domain';
import { undercoverManifest } from './manifest';

export const acc = accentOf(undercoverManifest.accent);

export const ROLE_LOOK: Record<Role, { emoji: string; label: string; was: string }> = {
    civilian: { emoji: '🙂', label: 'Civil', was: 'civil' },
    impostor: { emoji: '🎭', label: 'Impostor', was: 'impostor' },
    white: { emoji: '👻', label: 'Mr. White', was: 'Mr. White' },
};

export const WINNER_LOOK: Record<Winner, { emoji: string; title: string }> = {
    civilians: { emoji: '🎉', title: 'Ganan los civiles' },
    impostors: { emoji: '🎭', title: 'Gana el bando impostor' },
    white: { emoji: '👻', title: 'Gana Mr. White' },
};

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[], joiner: 'y' | 'o' = 'y'): string =>
    names.length < 2
        ? (names[0] ?? '')
        : `${names.slice(0, -1).join(', ')} ${joiner} ${names.at(-1)}`;

export const votesLabel = (votes: number): string => (votes === 1 ? '1 voto' : `${votes} votos`);

/** «Falta Ana», «Faltan Ana y Leo», «Faltan 5»: named while the list is short enough to hurry. */
export const missingLabel = (names: string[]): string => {
    if (names.length === 0) return 'Estáis todos';
    if (names.length > 3) return `Faltan ${names.length}`;
    return `${names.length === 1 ? 'Falta' : 'Faltan'} ${listNames(names)}`;
};

/** «Hay 2 impostores y un Mr. White entre vosotros». */
export const infiltratorsLabel = ({
    impostors,
    mrWhite,
}: {
    impostors: number;
    mrWhite: boolean;
}): string =>
    `Hay ${impostors === 1 ? '1 impostor' : `${impostors} impostores`}${mrWhite ? ' y un Mr. White' : ''} entre vosotros`;
