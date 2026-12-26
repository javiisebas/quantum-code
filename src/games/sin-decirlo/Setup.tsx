'use client';

import { Button } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { useState } from 'react';
import { BiShuffle } from 'react-icons/bi';
import type { LivePlayer } from '../_shared/live/live-session';
import {
    MIN_TEAM_SIZE,
    otherTeam,
    randomTeams,
    Rules,
    Team,
    TEAMS,
    teamsAreValid,
    totalRounds,
} from './domain';
import { acc, TEAM_LOOK } from './look';

/** Before the first turn: who is with whom. */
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
    onStart: (teams: Record<number, Team>) => void;
}) {
    const [teams, setTeams] = useState<Record<number, Team>>(() =>
        teamsAreValid(players, previousTeams) ? previousTeams : randomTeams(players),
    );
    const ready = teamsAreValid(players, teams);
    const rounds = totalRounds({ rules, players, teams });

    return (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-5 short:gap-3">
            <div className="flex flex-col items-center gap-1 text-center">
                <Eyebrow as="h2">¿Quién va con quién?</Eyebrow>
                <p className="text-sm text-gray-300">
                    {rules.seconds} segundos por turno,{' '}
                    {rounds === null ? `a ${rules.points} puntos` : `${rounds} rondas`}.
                </p>
            </div>
            <Surface className="flex min-h-0 w-full flex-col gap-3 p-4">
                <div className="grid min-h-0 grid-cols-2 gap-3 overflow-y-auto">
                    {TEAMS.map((team) => (
                        <div key={team} className="flex min-w-0 flex-col gap-2">
                            <p
                                className={ClassnameHelper.join(
                                    'text-sm font-bold tv:text-xl',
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
                                            'min-h-11 truncate rounded-xl px-3 text-left font-semibold text-white ring-1 ring-inset tv:text-xl',
                                            'focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/60',
                                            TEAM_LOOK[team].highlight,
                                        )}
                                    >
                                        {player.name}
                                    </button>
                                ))}
                        </div>
                    ))}
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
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
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                className="min-w-56 shrink-0"
                isDisabled={!ready}
                onPress={() => onStart(teams)}
            >
                Empezar
            </Button>
        </div>
    );
}
