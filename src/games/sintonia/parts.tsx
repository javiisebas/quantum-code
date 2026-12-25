'use client';

import { Chip } from '@/platform/ui/Chip';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { ScoreChips } from '@/platform/ui/Podium';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Dial, Needle } from './Dial';
import { standings, SintoniaState, Standing, WINNING_SCORE } from './domain';
import { acc, listNames, NEEDLE, NEEDLE_OTHER, pointsLabel, TEAM_LOOK } from './look';

/** Pieces both halves of Sintonía — the shared board and every phone — draw the same way. */

export const nameOf = (state: SintoniaState, seat: number): string =>
    state.players.find((player) => player.seat === seat)?.name ?? '';

/** Whose turn it is, in the colour of the team playing it. */
export function TurnLabel({ state }: { state: SintoniaState }) {
    if (state.mode === 'solo') {
        return <Eyebrow className={acc.text}>Pista de {state.psychic.name}</Eyebrow>;
    }
    const team = TEAM_LOOK[state.activeTeam];
    return (
        <Eyebrow className={team.text}>
            {state.suddenDeath ? 'Muerte súbita · ' : ''}
            {team.name} · pista de {state.psychic.name}
        </Eyebrow>
    );
}

/** The one thing everybody has to keep in their head while they aim. */
export function ClueLine({ state }: { state: SintoniaState }) {
    return state.clue ? (
        <p className="text-balance break-words text-3xl font-extrabold text-white sm:text-5xl short:text-2xl">
            «{state.clue}»
        </p>
    ) : (
        <p className="text-xl font-bold text-white sm:text-3xl">
            🗣️ {state.psychic.name} da la pista de viva voz
        </p>
    );
}

export function Score({ state }: { state: SintoniaState }) {
    if (state.mode === 'solo') {
        return (
            <ScoreChips
                entries={standings(state).map((line) => ({ ...line, unit: 'pts' }))}
                accentChip={acc.chip}
            />
        );
    }
    return (
        <div className="flex shrink-0 flex-wrap justify-center gap-2">
            {([0, 1] as const).map((team) => (
                <Chip key={team} className={TEAM_LOOK[team].chip}>
                    <span className="font-semibold">{TEAM_LOOK[team].name}</span>
                    <span className="font-bold tabular-nums text-white">
                        {state.scores[team] ?? 0}
                    </span>
                    <span className="text-[10px] opacity-70">/ {WINNING_SCORE}</span>
                </Chip>
            ))}
        </div>
    );
}

/** Who has answered already: the waiting has names, so the table does the hurrying. */
export function ReadyList({ state, seats }: { state: SintoniaState; seats: number[] }) {
    return (
        <ul className="flex flex-wrap justify-center gap-2" aria-live="polite">
            {seats.map((seat) => {
                const ready = state.ready.includes(seat);
                return (
                    <li key={seat}>
                        <Chip className={ready ? acc.chip : undefined}>
                            <span aria-hidden="true">{ready ? '✓' : '…'}</span>
                            <span className="font-semibold">{nameOf(state, seat)}</span>
                            <span className="sr-only">{ready ? 'listo' : 'pensando'}</span>
                        </Chip>
                    </li>
                );
            })}
        </ul>
    );
}

const initials = (name: string): string => name.trim().slice(0, 2);

const verdict = (points: number): string =>
    points === 4
        ? '¡En el blanco!'
        : points === 3
          ? '¡Casi, casi!'
          : points === 2
            ? 'Por los pelos'
            : 'En otra onda';

/**
 * The payoff. The lid is still shut when it mounts and swings open a beat later, and the numbers
 * wait for it: everyone in the room should be looking at the dial when it happens.
 */
export function Reveal({ state, me }: { state: SintoniaState; me?: number }) {
    const [open, setOpen] = useState(false);
    const [scored, setScored] = useState(false);
    useEffect(() => {
        const opening = window.setTimeout(() => setOpen(true), 500);
        const scoring = window.setTimeout(() => setScored(true), 1700);
        return () => {
            window.clearTimeout(opening);
            window.clearTimeout(scoring);
        };
    }, []);

    const { result, spectrum, target } = state;
    if (!result || !spectrum || target === null) return null;

    const isTeams = state.mode === 'teams';
    const needles: Needle[] = isTeams
        ? [{ id: 'team', value: result.teamDial ?? 50, color: NEEDLE }]
        : Object.entries(result.dials).map(([seat, value]) => ({
              id: seat,
              value,
              color: me === undefined || me === Number(seat) ? NEEDLE : NEEDLE_OTHER,
              label: initials(nameOf(state, Number(seat))),
          }));

    const rivals = state.activeTeam === 0 ? 1 : 0;
    const best = isTeams
        ? (result.gained[state.activeTeam] ?? 0)
        : me !== undefined && me !== state.psychic.seat
          ? (result.gained[me] ?? 0)
          : Math.max(0, ...Object.keys(result.dials).map((seat) => result.gained[Number(seat)]));
    const winners = Object.keys(result.dials)
        .map(Number)
        .filter((seat) => result.gained[seat] === best);

    return (
        <>
            {scored && best === 4 && (
                <ConfettiBurst key={state.nonce} colors={acc.confetti} intensity="round" />
            )}
            <ClueLine state={state} />
            <Dial spectrum={spectrum} target={target} covered={!open} needles={needles} />
            {/* Holds its height while the lid opens, so nothing jumps when the score lands. */}
            <div className="flex min-h-24 w-full flex-col items-center justify-center gap-3 text-center">
                {scored && (
                    <motion.div
                        className="flex flex-col items-center gap-2"
                        initial={{ opacity: 0, scale: 0.8, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 280, damping: 18 }}
                    >
                        <p className="text-2xl font-extrabold text-white short:text-xl">
                            {verdict(best)}
                        </p>
                        {isTeams ? (
                            <p className="text-sm text-gray-300">
                                <span className={TEAM_LOOK[state.activeTeam].text}>
                                    {TEAM_LOOK[state.activeTeam].name}
                                </span>{' '}
                                +{best}
                                {result.gained[rivals] > 0 ? (
                                    <>
                                        {' · '}
                                        <span className={TEAM_LOOK[rivals].text}>
                                            {TEAM_LOOK[rivals].name}
                                        </span>{' '}
                                        acierta el lado: +1
                                    </>
                                ) : best === 4 ? (
                                    ' · la apuesta no cuenta'
                                ) : (
                                    ` · ${TEAM_LOOK[rivals].name} no acierta el lado`
                                )}
                            </p>
                        ) : (
                            <p className="text-sm text-gray-300">
                                {me === undefined || me === state.psychic.seat
                                    ? best > 0
                                        ? `${listNames(winners.map((seat) => nameOf(state, seat)))}: +${best}. `
                                        : ''
                                    : `Te llevas ${pointsLabel(best)}. `}
                                {state.psychic.name} suma {result.gained[state.psychic.seat] ?? 0}{' '}
                                por su pista.
                            </p>
                        )}
                        {result.comeback && (
                            <Chip className={TEAM_LOOK[state.activeTeam].chip}>
                                ¡Remontada! {TEAM_LOOK[state.activeTeam].name} repite turno
                            </Chip>
                        )}
                    </motion.div>
                )}
            </div>
            {scored && <Score state={state} />}
        </>
    );
}

/** Everyone sharing first place. */
export const leaders = (board: Standing[]): Standing[] =>
    board.filter((line) => line.score === board[0]?.score);
