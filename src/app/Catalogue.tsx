'use client';

import { accentOf } from '@/games/_shared/accents';
import { gameManifests } from '@/games/registry';
import type { GameManifest } from '@/games/types';
import { FOCUS_RING } from '@/platform/ui/Button';
import { Chip } from '@/platform/ui/Chip';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Segmented } from '@/platform/ui/Segmented';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import Link from 'next/link';
import { useState } from 'react';
import { BiGroup, BiTv } from 'react-icons/bi';

const GROUPS = [
    { value: 'any', label: 'Todos', from: 0, to: Infinity },
    { value: 'small', label: '3 o 4', from: 3, to: 4 },
    { value: 'medium', label: '5 a 8', from: 5, to: 8 },
    { value: 'large', label: '9 o más', from: 9, to: Infinity },
];

const PURPLE = accentOf('purple').solidButton;

/** The games, narrowed by the one thing a group knows before choosing: how many they are. */
export function Catalogue() {
    const [groupId, setGroupId] = useState('any');
    const group = GROUPS.find(({ value }) => value === groupId) ?? GROUPS[0];
    const games = gameManifests.filter(
        (game) => game.minPlayers <= group.to && game.maxPlayers >= group.from,
    );

    return (
        <section aria-labelledby="catalogo">
            <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <Eyebrow className="text-purple-300">Soy anfitrión</Eyebrow>
                    <h2
                        id="catalogo"
                        className="mt-1 whitespace-nowrap text-xl font-bold text-white sm:text-2xl"
                    >
                        ¿Cuántos sois?
                    </h2>
                </div>
                <div className="sm:w-96">
                    <Segmented
                        options={GROUPS}
                        value={groupId}
                        onChange={setGroupId}
                        accentClass={PURPLE}
                        aria-label="Cuántos sois"
                    />
                </div>
            </div>

            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
                {games.map((game) => (
                    <li key={game.id}>
                        <GameCard game={game} />
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** A row on a phone, where eleven tall cards would be five screens of scrolling; a card above. */
function GameCard({ game }: { game: GameManifest }) {
    const accent = accentOf(game.accent);
    return (
        <Link
            href={`/host/${game.id}`}
            aria-label={`Crear una partida de ${game.name}`}
            className={ClassnameHelper.join('group block h-full rounded-3xl', FOCUS_RING)}
        >
            <Surface
                className={ClassnameHelper.join(
                    'relative flex h-full gap-4 overflow-hidden p-4 transition duration-300 sm:flex-col sm:p-5',
                    'hover:-translate-y-1 hover:bg-gray-900/90 motion-reduce:hover:translate-y-0',
                    accent.ringHover,
                )}
            >
                <div
                    aria-hidden="true"
                    className={ClassnameHelper.join(
                        'pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gradient-to-br to-transparent opacity-60 blur-2xl transition-opacity duration-300 group-hover:opacity-100',
                        accent.glow,
                    )}
                />
                <span className="text-3xl sm:text-4xl" aria-hidden="true">
                    {game.emoji}
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                    <h3 className="text-lg font-bold leading-tight text-white">{game.name}</h3>
                    <p className="mt-1 line-clamp-2 flex-1 text-pretty text-sm leading-snug text-gray-400 sm:mt-1.5 sm:line-clamp-none sm:leading-relaxed">
                        {game.tagline}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5 sm:mt-4 sm:gap-2">
                        <Chip tone="bare" className={accent.chip}>
                            <BiGroup size={14} aria-hidden="true" />
                            {game.players}
                            <span className="sr-only sm:not-sr-only">jugadores</span>
                        </Chip>
                        <Chip>{game.duration}</Chip>
                        {/* Stated BEFORE choosing: a group with no TV must not find out in the
                            lobby that the game cannot be played. */}
                        {game.needsSharedScreen && (
                            <Chip
                                tone="bare"
                                className="bg-amber-500/10 text-amber-300 ring-1 ring-inset ring-amber-500/30"
                            >
                                <BiTv size={13} aria-hidden="true" />
                                Necesita pantalla
                            </Chip>
                        )}
                    </div>
                </div>
            </Surface>
        </Link>
    );
}
