import { accentOf } from '../_shared/accents';
import { hitsOf, livesOf, losersOf, Standing, Table, winnersOf } from './domain';
import { bombaManifest } from './manifest';

export const acc = accentOf(bombaManifest.accent);

/** «Ana, Bea y Carlos». */
export const listNames = (names: string[]): string =>
    names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;

export const hitsLabel = (hits: number): string =>
    hits === 0 ? 'Ni un bombazo' : hits === 1 ? '1 bombazo' : `${hits} bombazos`;

/** What a player has to show for the game so far, as a mark: hearts left or bombs taken. */
export const markOf = (table: Table, seat: number): string | undefined => {
    const lives = livesOf(table, seat);
    if (lives !== null) return lives > 0 ? '❤️'.repeat(lives) : undefined;
    const hits = hitsOf(table, seat);
    return hits > 0 ? `💣 ${hits}` : undefined;
};

/** A line of the final table. Different results must read differently: that is how places tie. */
export const resultOf = (table: Table, line: Standing): string => {
    if (line.away) return 'Se fue';
    if (line.outAt !== null) return `Ronda ${line.outAt}`;
    return table.rules.lives === null
        ? `💣 ${line.hits}`
        : '❤️'.repeat(livesOf(table, line.seat) ?? 0);
};

/** The same result, spelled out for the player it belongs to. */
export const resultLabel = (table: Table, line: Standing): string => {
    if (line.away) return 'Te fuiste a media partida';
    if (line.outAt !== null) return `Fuera en la ronda ${line.outAt}`;
    if (table.rules.lives === null) return hitsLabel(line.hits);
    const left = livesOf(table, line.seat) ?? 0;
    return left === 1 ? 'Te sobra 1 vida' : `Te sobran ${left} vidas`;
};

const WINNER_LINES: ((names: string, many: boolean) => string)[] = [
    (names, many) => `${names}: ${many ? 'manos' : 'mano'} de artificiero.`,
    (names, many) => `${names} ${many ? 'salen' : 'sale'} sin despeinarse.`,
    (names, many) => `${names} ya ${many ? 'pueden' : 'puede'} desactivar cosas en las películas.`,
];

const LOSER_LINES: ((names: string, many: boolean) => string)[] = [
    (names, many) => `${names} ${many ? 'necesitan' : 'necesita'} cejas nuevas.`,
    (names, many) => `${names} ${many ? 'van' : 'va'} a oír un pitido hasta el martes.`,
    (names, many) => `Que nadie ${many ? 'les' : 'le'} acerque una cerilla a ${names}.`,
    (names, many) => `${names} ${many ? 'huelen' : 'huele'} a barbacoa desde aquí.`,
    (names, many) => `A ${names} ${many ? 'les' : 'le'} toca barrer los cristales.`,
];

/** Every device has to land on the same joke, so the round's nonce picks it. */
const lineFor = <T>(lines: readonly T[], nonce: string): T =>
    lines[[...nonce].reduce((sum, char) => sum + char.charCodeAt(0), 0) % lines.length];

export const winnerLine = (board: Standing[], nonce: string): string => {
    const names = winnersOf(board).map(({ name }) => name);
    if (names.length === 0) return 'No queda nadie para celebrarlo.';
    return lineFor(WINNER_LINES, nonce)(listNames(names), names.length > 1);
};

export const loserLine = (board: Standing[], nonce: string): string => {
    const names = losersOf(board).map(({ name }) => name);
    if (names.length === 0) return 'Empate total: os habéis quemado todos por igual.';
    return lineFor(LOSER_LINES, nonce)(listNames(names), names.length > 1);
};
