'use client';

import { Button } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { useState } from 'react';
import { BiShuffle } from 'react-icons/bi';
import type { LivePlayer } from '../_shared/live/live-session';
import {
    canPlayTeams,
    MIN_TEAM_SIZE,
    Mode,
    otherTeam,
    randomTeams,
    Rules,
    soloRounds,
    Team,
    teamsAreValid,
} from './domain';
import { acc, TEAM_LOOK } from './look';

/** Before the first turn: how this table wants to play, and who is with whom. */
export function Setup({
    players,
    rules,
    previousTeams,
    onStart,
}: {
    players: LivePlayer[];
    rules: Rules;
    /** A rematch keeps the teams it had. */
    previousTeams: Record<number, Team>;
    onStart: (mode: Mode, teams: Record<number, Team>) => void;
}) {
    const teamsAllowed = canPlayTeams(players.length);
    const [mode, setMode] = useState<Mode>(teamsAllowed ? 'teams' : 'solo');
    const [teams, setTeams] = useState<Record<number, Team>>(() =>
        teamsAreValid(players, previousTeams) ? previousTeams : randomTeams(players),
    );
    const ready = mode === 'solo' || teamsAreValid(players, teams);

    const options: { id: Mode; title: string; text: string; disabled?: boolean }[] = [
        {
            id: 'teams',
            title: 'Por equipos',
            text: teamsAllowed
                ? `Una aguja por equipo y el rival apuesta. A ${rules.winningScore} puntos.`
                : 'Hacen falta 4 jugadores.',
            disabled: !teamsAllowed,
        },
        {
            id: 'solo',
            title: 'Cada uno a lo suyo',
            text: `Todos apuntáis en secreto. ${soloRounds(players.length, rules.roundsPerPlayer)} rondas.`,
        },
    ];

    return (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-5 short:gap-3">
            <Eyebrow as="h2">¿Cómo jugáis?</Eyebrow>
            <div
                role="radiogroup"
                aria-label="Modo de juego"
                className="grid w-full gap-3 sm:grid-cols-2"
            >
                {options.map((option) => (
                    <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={mode === option.id}
                        disabled={option.disabled}
                        onClick={() => setMode(option.id)}
                        className={ClassnameHelper.join(
                            'rounded-2xl p-4 text-left ring-1 ring-inset transition',
                            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60',
                            'disabled:cursor-not-allowed disabled:opacity-50',
                            mode === option.id
                                ? acc.highlight
                                : 'bg-white/5 ring-white/10 enabled:hover:bg-white/10',
                        )}
                    >
                        <span className="block text-lg font-bold text-white">{option.title}</span>
                        <span className="mt-1 block text-sm text-gray-300">{option.text}</span>
                    </button>
                ))}
            </div>

            {mode === 'teams' && (
                <Surface className="flex min-h-0 w-full flex-col gap-3 p-4">
                    <div className="grid min-h-0 grid-cols-2 gap-3 overflow-y-auto">
                        {([0, 1] as const).map((team) => (
                            <div key={team} className="flex min-w-0 flex-col gap-2">
                                <p
                                    className={ClassnameHelper.join(
                                        'text-sm font-bold',
                                        TEAM_LOOK[team].text,
                                    )}
                                >
                                    {TEAM_LOOK[team].name}
                                </p>
                                {players
                                    .filter((player) => teams[player.seat] === team)
                                    .map((player) => (
                                        <button
                                            key={player.seat}
                                            type="button"
                                            aria-label={`Pasar a ${player.name} al ${TEAM_LOOK[otherTeam(team)].name}`}
                                            onClick={() =>
                                                setTeams((current) => ({
                                                    ...current,
                                                    [player.seat]: otherTeam(team),
                                                }))
                                            }
                                            className={ClassnameHelper.join(
                                                'min-h-11 truncate rounded-xl px-3 text-left font-semibold text-white ring-1 ring-inset',
                                                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60',
                                                TEAM_LOOK[team].highlight,
                                            )}
                                        >
                                            {player.name}
                                        </button>
                                    ))}
                            </div>
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-gray-400">
                            {ready
                                ? 'Toca un nombre para cambiarlo de equipo.'
                                : `Cada equipo necesita ${MIN_TEAM_SIZE} jugadores.`}
                        </p>
                        <Button
                            variant="secondary"
                            size="md"
                            startContent={<BiShuffle size={18} />}
                            onPress={() => setTeams(randomTeams(players))}
                        >
                            Mezclar
                        </Button>
                    </div>
                </Surface>
            )}

            <Button
                variant="accent"
                accentClass={acc.solidButton}
                className="min-w-56 shrink-0"
                isDisabled={!ready}
                onPress={() => onStart(mode, teams)}
            >
                Empezar
            </Button>
        </div>
    );
}
