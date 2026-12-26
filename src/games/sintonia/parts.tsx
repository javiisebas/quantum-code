'use client';

import { feedback } from '@/platform/feedback';
import { Chip } from '@/platform/ui/Chip';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { LivePlayer } from '../_shared/live/live-session';
import { listNames, pointsLabel } from '../_shared/text';
import { Dial, Needle } from './Dial';
import { otherTeam, SintoniaState, Standing, standings, Team } from './domain';
import { acc, NEEDLE, NEEDLE_OTHER, TEAM_LOOK } from './look';

/** Pieces both halves of Sintonía — the shared board and every phone — draw the same way. */

export const nameOf = (state: SintoniaState, seat: number): string =>
    state.players.find((player) => player.seat === seat)?.name ?? '';

/** Whose turn it is, in the colour of the team playing it, and how long is left to aim. */
export function TurnLabel({ state }: { state: SintoniaState }) {
    const team = TEAM_LOOK[state.activeTeam];
    return (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            {state.mode === 'solo' ? (
                <Eyebrow className={acc.text}>Pista de {state.psychic.name}</Eyebrow>
            ) : (
                <Eyebrow className={team.text}>
                    {state.suddenDeath ? 'Muerte súbita · ' : ''}
                    {team.name} · pista de {state.psychic.name}
                </Eyebrow>
            )}
            {state.guessEndsAt !== null && (
                <Countdown endsAt={state.guessEndsAt} totalMs={state.guessSeconds * 1_000} />
            )}
        </div>
    );
}

/** The one thing everybody has to keep in their head while they aim. */
export function ClueLine({ state }: { state: SintoniaState }) {
    return state.clue ? (
        <p className="text-balance break-words text-3xl font-extrabold text-white sm:text-5xl short:text-2xl tv:text-7xl">
            «{state.clue}»
        </p>
    ) : (
        <p className="text-balance text-xl font-bold text-white sm:text-3xl tv:text-5xl">
            🗣️ {state.psychic.name} da la pista de viva voz
        </p>
    );
}

/** The score so far. No medals until the end: in the first turns nearly everybody has nothing. */
export function Score({ state, me }: { state: SintoniaState; me?: number }) {
    if (state.mode === 'solo') {
        return (
            <PlayerChips
                aria-label="Marcador"
                players={standings(state).map(({ id, name, score }) => ({
                    seat: id,
                    name,
                    note: String(score),
                }))}
                me={me}
                accentChip={acc.chip}
            />
        );
    }
    return (
        <div className="flex shrink-0 flex-wrap justify-center gap-2">
            {([0, 1] as const).map((team) => (
                <Chip
                    key={team}
                    className={ClassnameHelper.join('text-sm lg:text-base', TEAM_LOOK[team].chip)}
                >
                    <span className="font-semibold">{TEAM_LOOK[team].name}</span>
                    <span className="font-bold tabular-nums text-white">
                        {state.scores[team] ?? 0}
                    </span>
                    <span className="text-xs opacity-70">/ {state.winningScore}</span>
                </Chip>
            ))}
        </div>
    );
}

/** Who has answered already: the waiting has names, so the table does the hurrying. */
export function Answers({
    players,
    ready,
    me,
}: {
    players: LivePlayer[];
    ready: number[];
    me?: number;
}) {
    return (
        <PlayerChips
            players={players.map((player) => ({
                ...player,
                status: ready.includes(player.seat) ? 'ready' : 'waiting',
            }))}
            me={me}
            accentChip={acc.chip}
        />
    );
}

const TeamName = ({ team }: { team: Team }) => (
    <span className={ClassnameHelper.join('font-semibold', TEAM_LOOK[team].text)}>
        {TEAM_LOOK[team].name}
    </span>
);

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
    const { result, spectrum, target } = state;
    const isTeams = state.mode === 'teams';
    const onBoard = me === undefined;
    // A phone celebrates its own points; the board, anybody's.
    const gained =
        me === undefined
            ? Math.max(0, ...Object.values(result?.gained ?? {}))
            : (result?.gained[isTeams ? state.teams[me] : me] ?? 0);
    const outcome = gained > 0 ? 'success' : 'fail';
    useEffect(() => {
        const opening = window.setTimeout(() => {
            setOpen(true);
            if (onBoard) feedback('reveal');
        }, 500);
        const scoring = window.setTimeout(() => {
            setScored(true);
            feedback(outcome);
        }, 1700);
        return () => {
            window.clearTimeout(opening);
            window.clearTimeout(scoring);
        };
    }, [onBoard, outcome]);

    if (!result || !spectrum || target === null) return null;

    const needles: Needle[] = isTeams
        ? [{ id: 'team', value: result.teamDial ?? 50, color: NEEDLE }]
        : Object.entries(result.dials).map(([seat, value]) => ({
              id: seat,
              value,
              color: me === undefined || me === Number(seat) ? NEEDLE : NEEDLE_OTHER,
              label: initials(nameOf(state, Number(seat))),
          }));

    const rivals = otherTeam(state.activeTeam);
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
                        <p className="text-2xl font-extrabold text-white short:text-xl tv:text-5xl">
                            {verdict(best)}
                        </p>
                        {/* One fact per line on a phone: run together they broke mid-sentence. */}
                        <div className="flex flex-col items-center gap-x-4 gap-y-1 text-balance text-sm text-gray-300 sm:flex-row sm:flex-wrap sm:justify-center tv:text-xl">
                            {isTeams ? (
                                <>
                                    <p>
                                        <TeamName team={state.activeTeam} />: +{best}
                                    </p>
                                    <p>
                                        {best === 4 ? (
                                            'Con pleno, la apuesta no cuenta'
                                        ) : result.gained[rivals] > 0 ? (
                                            <>
                                                <TeamName team={rivals} />: +1 por acertar el lado
                                            </>
                                        ) : (
                                            <>
                                                <TeamName team={rivals} />: sin punto en la apuesta
                                            </>
                                        )}
                                    </p>
                                </>
                            ) : (
                                <>
                                    {me !== undefined && me !== state.psychic.seat ? (
                                        <p>Te llevas {pointsLabel(best)}</p>
                                    ) : (
                                        best > 0 && (
                                            <p>
                                                {listNames(
                                                    winners.map((seat) => nameOf(state, seat)),
                                                )}
                                                : +{best}
                                            </p>
                                        )
                                    )}
                                    <p>
                                        {me === state.psychic.seat
                                            ? 'Tu pista'
                                            : `La pista de ${state.psychic.name}`}
                                        : +{result.gained[state.psychic.seat] ?? 0}
                                    </p>
                                </>
                            )}
                        </div>
                        {result.comeback && (
                            <Chip className={TEAM_LOOK[state.activeTeam].chip}>
                                ¡Remontada! {TEAM_LOOK[state.activeTeam].name} repite turno
                            </Chip>
                        )}
                    </motion.div>
                )}
            </div>
            {scored && <Score state={state} me={me} />}
        </>
    );
}

/** Everyone sharing first place, or nobody while there are no points to win with. */
export const leaders = (board: Standing[]): Standing[] =>
    board.filter((line) => line.score > 0 && line.score === board[0].score);
