'use client';

import { Chip } from '@/platform/ui/Chip';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerAvatar } from '@/platform/ui/PlayerAvatar';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { ReactNode } from 'react';

/**
 * The right half of every lobby: who is here, and the one action that starts the game.
 *
 * Two deliberate calls:
 *
 *  - **Ghost seats.** When fewer than `min` players have joined, the empty slots are drawn as
 *    dashed placeholders. The old lobby said "0 jugadores", then "Esperando a que se unan los
 *    jugadores…", then greyed the button, then added "Mínimo 3 jugadores para empezar" — four
 *    separate pieces of chrome to express one idea. Three empty boxes filling up as phones
 *    arrive says it in a glance, and the room reads as *waiting for you* rather than *broken*.
 *
 *  - **The roster is the only scrollable thing on the page.** It claims `flex-1 min-h-0` and
 *    scrolls inside itself, so a full room of 16 can never push the CTA off the screen.
 */
export function LobbyPanel({
    names,
    min,
    max,
    accentChip,
    action,
    footer,
    label = 'Jugadores',
    caption,
}: {
    /** Players currently in the room, in join order. */
    names: string[];
    min: number;
    max: number;
    /** The game's accent chip classes, so the roster carries its colour. */
    accentChip?: string;
    /** The single primary action for this screen (start / deal / new round). */
    action: ReactNode;
    /** Optional secondary action row under the CTA. */
    footer?: ReactNode;
    /**
     * What the people in this list ARE. Nearly always players — but Codenames' phones are
     * spymasters reading one shared map, not seats in a round, and calling them "Jugadores" would
     * be a lie the lobby tells to look uniform.
     */
    label?: string;
    /** One line under the label saying what they're here for. */
    caption?: string;
}) {
    const missing = Math.max(0, min - names.length);
    const full = names.length >= max;

    return (
        <Surface className="flex h-full max-h-full flex-col gap-4 p-5 sm:p-6 short:gap-3 short:p-4">
            <div className="flex shrink-0 items-baseline justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                    <Eyebrow as="h2">{label}</Eyebrow>
                    <p className="truncate text-xs text-gray-500">
                        {caption ??
                            (names.length === 0
                                ? 'Aparecen aquí al entrar'
                                : 'Ya están dentro de la sala')}
                    </p>
                </div>
                <Chip className={names.length >= min ? accentChip : undefined}>
                    <span className="font-mono tabular-nums">
                        {names.length} / {max}
                    </span>
                </Chip>
            </div>

            {/*
             * Centred while it fits — a lobby is empty precisely when the host is looking at it,
             * and the seats should sit in the middle of the panel rather than clinging to the top
             * — and it grows outward from there as phones arrive.
             *
             * `safe center` (not plain `content-center`) is load-bearing: once the list overflows,
             * plain centring pushes the first rows out of the TOP of the scroll box, where they
             * cannot be scrolled back to. `safe` degrades to `start` exactly then, so a full room
             * of 12 stays reachable. `overflow-y-auto` makes this the ONE scrollable region on the
             * page, so a full roster can never push the CTA off-screen.
             */}
            <ul
                className={ClassnameHelper.join(
                    'grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto [align-content:safe_center]',
                    names.length <= 6 && 'lg:grid-cols-1',
                )}
                aria-live="polite"
            >
                {names.map((name, index) => (
                    <li key={`${name}-${index}`}>
                        <Surface
                            tone="inset"
                            radius="xl"
                            className="flex items-center gap-2.5 p-2.5 text-left short:p-2 lg:gap-3 tv:p-3.5"
                        >
                            {/* The seat number is how a player says "me" out loud once the round
                                starts, so the lobby is where they learn it. It leads the row rather
                                than floating at the far end of it, where a wide TV row left it
                                stranded across a gap of nothing. */}
                            <span className="hidden w-4 shrink-0 text-center font-mono text-xs tabular-nums text-gray-500 lg:block">
                                {index + 1}
                            </span>
                            <PlayerAvatar name={name} className={accentChip} />
                            <span className="min-w-0 flex-1 truncate font-semibold text-white tv:text-lg">
                                {name}
                            </span>
                        </Surface>
                    </li>
                ))}

                {Array.from({ length: missing }).map((_, index) => (
                    <li key={`ghost-${index}`}>
                        <div
                            aria-hidden="true"
                            className="flex items-center gap-2.5 rounded-xl border border-dashed border-white/15 p-2.5 short:p-2 lg:gap-3 tv:p-3.5"
                        >
                            <span className="hidden w-4 shrink-0 text-center font-mono text-xs text-gray-600 lg:block">
                                {names.length + index + 1}
                            </span>
                            <span className="size-8 shrink-0 rounded-full bg-white/5 short:size-7" />
                            <span className="h-2.5 w-full max-w-24 rounded-full bg-white/5" />
                        </div>
                    </li>
                ))}
            </ul>

            <div className="flex shrink-0 flex-col gap-2">
                {full && (
                    <p className="text-center text-xs text-amber-300">
                        Sala llena: no cabe nadie más.
                    </p>
                )}
                {action}
                {footer}
            </div>
        </Surface>
    );
}
