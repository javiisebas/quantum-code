'use client';

import { IconButton } from '@/platform/ui/Button';
import { Chip } from '@/platform/ui/Chip';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerAvatar } from '@/platform/ui/PlayerAvatar';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { ReactNode } from 'react';
import { BiUndo, BiX } from 'react-icons/bi';

/** Somebody in the room. */
export interface LobbyPlayer {
    seat: number;
    name: string;
}

/**
 * One name and what can be done with it. The key keeps its full 44px, but the name only gives way
 * to the glyph in the middle of it: in a phone's two columns there is no room for both.
 */
function PlayerRow({
    name,
    position,
    avatarClass,
    isOut = false,
    action,
}: {
    name: string;
    position?: number;
    avatarClass?: string;
    isOut?: boolean;
    action?: { label: string; icon: ReactNode; onPress: () => void };
}) {
    return (
        <Surface
            tone="inset"
            radius="xl"
            className={ClassnameHelper.join(
                'relative flex min-h-11 items-center gap-2.5 p-2.5 text-left short:p-2 lg:gap-3 tv:p-3.5',
                action && '!pr-9',
            )}
        >
            {/* The seat number is how a player says "me" out loud once the round starts, so the
                lobby is where they learn it. It leads the row rather than floating at the far end
                of it, where a wide TV row left it stranded across a gap of nothing. */}
            <span className="hidden w-4 shrink-0 text-center font-mono text-xs tabular-nums text-gray-500 lg:block">
                {position}
            </span>
            <PlayerAvatar name={name} className={avatarClass} />
            <span
                className={ClassnameHelper.join(
                    'min-w-0 flex-1 truncate font-semibold tv:text-lg',
                    isOut ? 'text-gray-400 line-through' : 'text-white',
                )}
            >
                {name}
            </span>
            {action && (
                <span className="absolute inset-y-0 right-0 flex items-center">
                    <IconButton
                        surface="bar"
                        size="md"
                        aria-label={action.label}
                        onPress={action.onPress}
                    >
                        {action.icon}
                    </IconButton>
                </span>
            )}
        </Surface>
    );
}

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
    players,
    ownSeat,
    onRemove,
    removed,
    onRestore,
    min,
    max,
    accentChip,
    action,
    footer,
    label = 'Jugadores',
    caption,
}: {
    /** Players currently in the room, in join order. */
    players: LobbyPlayer[];
    /** The seat of this very device, which cannot be taken out from the list. */
    ownSeat?: number;
    onRemove: (player: LobbyPlayer) => void;
    /** Players the host has taken out, who can be brought back. */
    removed: LobbyPlayer[];
    onRestore: (player: LobbyPlayer) => void;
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
    const missing = Math.max(0, min - players.length);
    const full = players.length >= max;

    return (
        <Surface className="flex h-full max-h-full flex-col gap-4 p-5 sm:p-6 short:gap-3 short:p-4">
            <div className="flex shrink-0 items-baseline justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                    <Eyebrow as="h2">{label}</Eyebrow>
                    <p className="truncate text-xs text-gray-500">
                        {caption ??
                            (players.length === 0
                                ? 'Aparecen aquí al entrar'
                                : 'Ya están dentro de la sala')}
                    </p>
                </div>
                <Chip className={players.length >= min ? accentChip : undefined}>
                    <span className="font-mono tabular-nums">
                        {players.length} / {max}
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
                    players.length + removed.length <= 6 && 'lg:grid-cols-1',
                )}
                aria-live="polite"
            >
                {players.map((player, index) => (
                    <li key={player.seat}>
                        <PlayerRow
                            name={player.name}
                            position={index + 1}
                            avatarClass={accentChip}
                            action={
                                player.seat === ownSeat
                                    ? undefined
                                    : {
                                          label: `Quitar a ${player.name}`,
                                          icon: <BiX size={18} />,
                                          onPress: () => onRemove(player),
                                      }
                            }
                        />
                    </li>
                ))}

                {Array.from({ length: missing }).map((_, index) => (
                    <li key={`ghost-${index}`}>
                        <div
                            aria-hidden="true"
                            className="flex items-center gap-2.5 rounded-xl border border-dashed border-white/15 p-2.5 short:p-2 lg:gap-3 tv:p-3.5"
                        >
                            <span className="hidden w-4 shrink-0 text-center font-mono text-xs text-gray-600 lg:block">
                                {players.length + index + 1}
                            </span>
                            <span className="size-8 shrink-0 rounded-full bg-white/5 short:size-7" />
                            <span className="h-2.5 w-full max-w-24 rounded-full bg-white/5" />
                        </div>
                    </li>
                ))}

                {removed.map((player) => (
                    <li key={player.seat}>
                        <PlayerRow
                            name={player.name}
                            isOut
                            action={{
                                label: `Volver a contar con ${player.name}`,
                                icon: <BiUndo size={18} />,
                                onPress: () => onRestore(player),
                            }}
                        />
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
