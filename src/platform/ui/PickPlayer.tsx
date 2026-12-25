'use client';

import { FOCUS_RING } from '@/platform/ui/Button';
import { PlayerAvatar } from '@/platform/ui/PlayerAvatar';
import { useRadioGroup } from '@/platform/ui/radio-group';
import { ClassnameHelper } from '@/platform/util/classnames';
import { BiCheck } from 'react-icons/bi';

/**
 * Point at someone: a vote, an accusation, whose turn is next. It only holds the choice — arrow
 * keys choose as they move, so a vote that cannot be taken back needs its own button to send it.
 */
export function PickPlayer({
    players,
    value,
    onChange,
    disabledSeats = [],
    accentClass,
    isDisabled = false,
    'aria-label': ariaLabel = 'Elige a un jugador',
}: {
    players: readonly { seat: number; name: string }[];
    value: number | null;
    onChange: (seat: number) => void;
    /** Players who cannot be chosen: yourself, whoever is out. */
    disabledSeats?: readonly number[];
    /** Look of the chosen player: `accentOf(...).solidButton`, or `.highlight` for a softer one. */
    accentClass: string;
    /** Locks the whole group once the choice is sent; the chosen player stays lit. */
    isDisabled?: boolean;
    'aria-label'?: string;
}) {
    const items = players.map(({ seat }) => ({
        value: seat,
        disabled: isDisabled || disabledSeats.includes(seat),
    }));
    const radioProps = useRadioGroup({ items, value, onChange });

    return (
        <div
            role="radiogroup"
            aria-label={ariaLabel}
            aria-disabled={isDisabled || undefined}
            className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3"
        >
            {players.map(({ seat, name }, index) => {
                const selected = seat === value;
                return (
                    <button
                        key={seat}
                        {...radioProps(items[index])}
                        className={ClassnameHelper.join(
                            'flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl px-3 py-2 text-left ring-1 ring-inset transition short:min-h-12',
                            'enabled:active:scale-[0.99] disabled:cursor-not-allowed',
                            FOCUS_RING,
                            selected
                                ? 'ring-white/25'
                                : 'bg-white/5 text-white ring-white/15 enabled:hover:bg-white/10 disabled:opacity-40',
                            selected && accentClass,
                        )}
                    >
                        <PlayerAvatar name={name} className={selected ? 'bg-black/15' : undefined}>
                            {selected ? <BiCheck size={20} /> : undefined}
                        </PlayerAvatar>
                        <span className="line-clamp-2 min-w-0 break-words font-semibold leading-tight">
                            {name}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
