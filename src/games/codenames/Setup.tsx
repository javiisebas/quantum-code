'use client';

import { Button, FOCUS_RING_LIGHT } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { useState } from 'react';
import { BiShuffle } from 'react-icons/bi';
import type { LivePlayer } from '../_shared/live/live-session';
import {
    fitSpies,
    MIN_TEAM_SIZE,
    otherTeam,
    randomSpies,
    randomTeams,
    Team,
    teamMembers,
    TEAMS,
    teamsAreValid,
} from './domain';
import { acc, TEAM_LOOK } from './look';

interface Sides {
    teams: Record<number, Team>;
    spies: Record<Team, number>;
}

const shuffled = (players: LivePlayer[]): Sides => {
    const teams = randomTeams(players);
    return { teams, spies: randomSpies(players, teams) };
};

/** Before the first match: who is with whom, and who gives the clues. */
export function Setup({
    players,
    previous,
    onStart,
}: {
    players: LivePlayer[];
    /** Coming back from a match keeps the teams it had. */
    previous: Sides;
    onStart: (teams: Record<number, Team>, spies: Record<Team, number>) => void;
}) {
    const [{ teams, spies }, setSides] = useState<Sides>(() =>
        teamsAreValid(players, previous.teams)
            ? { teams: previous.teams, spies: previous.spies }
            : shuffled(players),
    );
    const ready = teamsAreValid(players, teams);

    const change = (seat: number, team: Team) =>
        setSides((current) => {
            const next = { ...current.teams, [seat]: team };
            return { teams: next, spies: fitSpies(players, next, current.spies) };
        });
    const appoint = (seat: number, team: Team) =>
        setSides((current) => ({ ...current, spies: { ...current.spies, [team]: seat } }));

    return (
        <div className="flex w-full max-w-3xl flex-col items-center gap-5 short:gap-3">
            <Eyebrow as="h2">Equipos y jefes de espías</Eyebrow>
            <Surface className="flex w-full flex-col gap-4 p-4 short:gap-3">
                <div className="grid grid-cols-2 gap-3 sm:gap-6">
                    {TEAMS.map((team) => (
                        <div key={team} className="flex min-w-0 flex-col gap-2">
                            <p
                                className={ClassnameHelper.join(
                                    'text-base font-bold tv:text-xl',
                                    TEAM_LOOK[team].text,
                                )}
                            >
                                Equipo {TEAM_LOOK[team].name}
                            </p>
                            {teamMembers({ players, teams }, team).map(({ seat, name }) => {
                                const isSpy = spies[team] === seat;
                                return (
                                    <div key={seat} className="flex min-w-0 gap-1.5">
                                        <button
                                            type="button"
                                            aria-label={`Pasar a ${name} al equipo ${TEAM_LOOK[otherTeam(team)].name}`}
                                            onClick={() => change(seat, otherTeam(team))}
                                            className={ClassnameHelper.join(
                                                'min-h-11 min-w-0 flex-1 truncate rounded-xl px-3 text-left font-semibold text-white ring-1 ring-inset transition hover:brightness-125 tv:text-lg',
                                                FOCUS_RING_LIGHT,
                                                TEAM_LOOK[team].highlight,
                                            )}
                                        >
                                            {name}
                                        </button>
                                        <button
                                            type="button"
                                            aria-pressed={isSpy}
                                            aria-label={`${name}, jefe de espías del equipo ${TEAM_LOOK[team].name}`}
                                            onClick={() => appoint(seat, team)}
                                            className={ClassnameHelper.join(
                                                'size-11 shrink-0 rounded-xl text-xl transition',
                                                FOCUS_RING_LIGHT,
                                                isSpy
                                                    ? TEAM_LOOK[team].solidButton
                                                    : 'bg-white/5 opacity-40 grayscale hover:opacity-80',
                                            )}
                                        >
                                            🕵️
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-gray-400">
                        {ready
                            ? 'Toca un nombre para cambiarlo de equipo y 🕵️ para hacerlo jefe.'
                            : `Cada equipo necesita ${MIN_TEAM_SIZE} jugadores.`}
                    </p>
                    <Button
                        variant="secondary"
                        size="md"
                        startContent={<BiShuffle size={18} />}
                        onPress={() => setSides(shuffled(players))}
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
                onPress={() => onStart(teams, spies)}
            >
                Repartir las palabras
            </Button>
        </div>
    );
}
