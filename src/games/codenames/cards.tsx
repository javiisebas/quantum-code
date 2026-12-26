'use client';

import { FOCUS_RING_LIGHT } from '@/platform/ui/Button';
import { initialOf } from '@/platform/ui/initial-of';
import { ClassnameHelper } from '@/platform/util/classnames';
import type { ReactNode } from 'react';
import { BiSolidSkull } from 'react-icons/bi';
import type { CardColor, Team } from './domain';
import { CARD_LOOK, COLOR_NAME, TEAM_LOOK } from './look';

const longestPart = (word: string): number =>
    Math.max(...word.split(' ').map((part) => part.length), 1);

/** As big as the card allows: `size` is how much width a one-letter word would take. */
const fitted = (word: string, size: number, min: string, max: string) => ({
    fontSize: `clamp(${min}, min(${Math.round(size / longestPart(word))}cqw, 32cqh), ${max})`,
});

/** The colour said without colour, for whoever can't tell red from blue. */
const GLYPH: Record<CardColor, ReactNode> = {
    red: 'R',
    blue: 'A',
    neutral: null,
    assassin: <BiSolidSkull />,
};

const Glyph = ({ color, className }: { color: CardColor; className?: string }) => (
    <span
        aria-hidden="true"
        className={ClassnameHelper.join(
            'absolute left-1 top-0.5 text-[0.625rem] font-bold leading-none opacity-60',
            className,
        )}
    >
        {GLYPH[color]}
    </span>
);

const FACE =
    'flex h-full w-full items-center justify-center rounded-lg p-1 font-semibold shadow-md tv:rounded-xl';

/** A card on the shared board: dark until somebody turns it over. */
export function BoardCard({
    word,
    color,
    ghost,
    isLast,
    isSelected,
    pointers,
    team,
    onPress,
}: {
    word: string;
    /** Null while it is a secret. */
    color: CardColor | null;
    /** Turned over only to show the key at the end. */
    ghost: boolean;
    isLast: boolean;
    isSelected: boolean;
    /** Names of who is pointing at it. */
    pointers: string[];
    team: Team;
    onPress?: () => void;
}) {
    const text = (
        <span
            className="w-full hyphens-auto break-words text-center uppercase leading-[1.1]"
            style={fitted(word, 118, '0.75rem', '2.75rem')}
        >
            {word}
        </span>
    );
    const pointed = pointers.length > 0 ? `, la señala ${pointers.join(', ')}` : '';
    return (
        <button
            type="button"
            disabled={!onPress}
            onClick={onPress}
            aria-pressed={onPress ? isSelected : undefined}
            aria-label={color ? `${word}, ${COLOR_NAME[color]}` : `${word}${pointed}`}
            className={ClassnameHelper.join(
                'perspective relative block appearance-none rounded-lg border-0 bg-transparent p-0 text-sm transition-opacity [container-type:size] tv:rounded-xl',
                FOCUS_RING_LIGHT,
                ghost && 'opacity-50',
            )}
        >
            <div className={ClassnameHelper.join('flip-card-inner', color && 'flipped')}>
                <div
                    className={ClassnameHelper.join(
                        'flip-card-front bg-slate-700 text-slate-50 ring-1 ring-inset ring-white/10 transition duration-300',
                        FACE,
                        onPress && 'hover:bg-slate-600',
                        pointers.length > 0 && `ring-2 ring-current ${TEAM_LOOK[team].text}`,
                        isSelected && 'bg-slate-600 text-white ring-4 ring-amber-300',
                    )}
                >
                    {text}
                    {pointers.length > 0 && (
                        <span className="absolute inset-x-1 bottom-1 flex justify-center gap-1 overflow-hidden">
                            {pointers.map((name, index) => (
                                <span
                                    key={index}
                                    className={ClassnameHelper.join(
                                        'min-w-0 truncate rounded-full px-2 text-xs font-bold tv:text-sm',
                                        TEAM_LOOK[team].solidButton,
                                    )}
                                >
                                    {name}
                                </span>
                            ))}
                        </span>
                    )}
                </div>
                <div
                    className={ClassnameHelper.join(
                        'flip-card-back',
                        FACE,
                        CARD_LOOK[color ?? 'neutral'],
                        isLast && 'ring-4 ring-white/80',
                    )}
                >
                    {color && <Glyph color={color} className="left-2 top-1.5 text-xs tv:text-sm" />}
                    {text}
                </div>
            </div>
        </button>
    );
}

export interface Tile {
    index: number;
    word: string;
    /** Null = still a secret for whoever is looking. */
    color: CardColor | null;
    /** Out of play, or never turned over once it has ended. */
    isDim: boolean;
}

/**
 * The 25 words on a phone. Three columns and not the board's five: at 375 px that is the
 * difference between reading a word and guessing it.
 */
export function TileGrid({
    tiles,
    label,
    selected = null,
    pointers,
    onPress,
}: {
    tiles: Tile[];
    label: string;
    selected?: number | null;
    /** Names of who points at each card. */
    pointers?: (index: number) => string[];
    onPress?: (index: number) => void;
}) {
    return (
        <ul
            aria-label={label}
            className="grid w-full flex-1 auto-rows-[minmax(2.25rem,1fr)] grid-cols-3 gap-1.5 short:gap-1"
        >
            {tiles.map((tile) => (
                <li key={tile.index} className="min-w-0">
                    <WordTile
                        {...tile}
                        isSelected={selected === tile.index}
                        pointers={pointers?.(tile.index) ?? []}
                        onPress={onPress && !tile.color ? () => onPress(tile.index) : undefined}
                    />
                </li>
            ))}
        </ul>
    );
}

function WordTile({
    word,
    color,
    isDim,
    isSelected,
    pointers,
    onPress,
}: Omit<Tile, 'index'> & { isSelected: boolean; pointers: string[]; onPress?: () => void }) {
    const className = ClassnameHelper.join(
        'relative flex h-full w-full items-center justify-center rounded-lg px-0.5 font-semibold transition [container-type:size]',
        color ? CARD_LOOK[color] : 'bg-slate-700 text-slate-50 ring-1 ring-inset ring-white/10',
        'shadow-none',
        isDim && 'opacity-40',
        isSelected && 'bg-slate-600 text-white ring-2 ring-amber-300',
        FOCUS_RING_LIGHT,
    );
    const content = (
        <>
            {color && <Glyph color={color} />}
            <span
                className="block w-full hyphens-auto break-words text-center leading-[1.1] tracking-tight first-letter:uppercase"
                style={fitted(word, 145, '0.875rem', '1.125rem')}
            >
                {word}
            </span>
            {pointers.length > 0 && (
                <span aria-hidden="true" className="absolute right-0.5 top-0.5 flex gap-0.5">
                    {pointers.map((name, index) => (
                        <span
                            key={index}
                            className="flex size-4 items-center justify-center rounded-full bg-amber-300 text-[0.625rem] font-bold uppercase text-gray-900"
                        >
                            {initialOf(name)}
                        </span>
                    ))}
                </span>
            )}
        </>
    );
    if (!onPress) {
        return (
            <div className={className}>
                {content}
                {color && <span className="sr-only">, {COLOR_NAME[color]}</span>}
            </div>
        );
    }
    return (
        <button
            type="button"
            aria-pressed={isSelected}
            aria-label={
                pointers.length > 0 ? `${word}, la señala ${pointers.join(', ')}` : undefined
            }
            onClick={onPress}
            className={className}
        >
            {content}
        </button>
    );
}
