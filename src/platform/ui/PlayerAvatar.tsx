import { initialOf } from '@/platform/ui/initial-of';
import { ClassnameHelper } from '@/platform/util/classnames';
import { ReactNode } from 'react';

/** A player's initial in a disc. Decorative: the name always stands next to it. */
export function PlayerAvatar({
    name,
    className,
    children,
}: {
    name: string;
    /** Tint, e.g. the game's accent chip. */
    className?: string;
    /** Replaces the initial (a check on the chosen player). */
    children?: ReactNode;
}) {
    return (
        <span
            aria-hidden="true"
            className={ClassnameHelper.join(
                'flex size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-bold uppercase text-gray-200 short:size-7',
                className,
            )}
        >
            {children ?? initialOf(name)}
        </span>
    );
}
