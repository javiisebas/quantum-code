import { Chip } from '@/platform/ui/Chip';
import { ClassnameHelper } from '@/platform/util/classnames';
import { ReactNode } from 'react';
import { BiCheck, BiX } from 'react-icons/bi';

export type PlayerStatus = 'ready' | 'waiting' | 'active' | 'out';

export interface PlayerChip {
    seat: number;
    name: string;
    status?: PlayerStatus;
    /** Something short beside the name: `+2`, `3 votos`. */
    note?: string;
}

const STATUS: Record<PlayerStatus, { spoken: string; icon: ReactNode }> = {
    ready: { spoken: 'listo', icon: <BiCheck className="-ml-1 size-[1.25em]" /> },
    waiting: {
        spoken: 'esperando',
        icon: <span className="size-2 rounded-full ring-1 ring-inset ring-white/50" />,
    },
    active: { spoken: 'en turno', icon: <span className="size-2 rounded-full bg-current" /> },
    out: { spoken: 'fuera', icon: <BiX className="-ml-1 size-[1.25em]" /> },
};

/**
 * Everyone in the game and how each one is doing, in as little room as a full table of 12 allows.
 * The state is a mark as well as a colour, so it reads from the sofa and without colour vision.
 */
export function PlayerChips({
    players,
    me,
    accentChip,
    'aria-label': ariaLabel = 'Jugadores',
}: {
    players: readonly PlayerChip[];
    /** The seat of whoever is looking, on a phone. */
    me?: number | null;
    /** The game's accent chip classes: `accentOf(...).chip`. */
    accentChip: string;
    'aria-label'?: string;
}) {
    return (
        <ul aria-label={ariaLabel} className="flex w-full flex-wrap justify-center gap-2">
            {players.map(({ seat, name, status, note }) => (
                <li key={seat} className="relative min-w-0 max-w-full">
                    <Chip
                        className={ClassnameHelper.join(
                            'max-w-full py-1.5 text-sm transition-colors lg:px-4 lg:text-base short:py-1',
                            (status === 'ready' || status === 'active') && accentChip,
                            status === 'active' && 'ring-2 ring-current',
                            status === 'out' && 'text-gray-500',
                        )}
                    >
                        {status && (
                            <span aria-hidden="true" className="flex shrink-0 items-center">
                                {STATUS[status].icon}
                            </span>
                        )}
                        <span
                            className={ClassnameHelper.join(
                                'max-w-[8rem] truncate font-semibold lg:max-w-[14rem]',
                                status === 'out' && 'line-through',
                            )}
                        >
                            {name}
                        </span>
                        {seat === me && <span className="shrink-0 font-normal">(tú)</span>}
                        {status && <span className="sr-only">, {STATUS[status].spoken}</span>}
                        {note && (
                            <span className="shrink-0 font-bold tabular-nums text-white">
                                {note}
                            </span>
                        )}
                    </Chip>
                </li>
            ))}
        </ul>
    );
}
