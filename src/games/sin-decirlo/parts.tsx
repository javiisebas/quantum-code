'use client';

import { Chip } from '@/platform/ui/Chip';
import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { hitsLabel } from '../_shared/text';
import { motion } from 'framer-motion';
import type { Card } from './content';
import {
    countOf,
    nextOutcome,
    Outcome,
    outcomesOf,
    pointsOf,
    SinDecirloState,
    TEAMS,
} from './domain';
import { OUTCOME_LOOK, signed, TEAM_LOOK } from './look';

/** Pieces that the shared board and the phones draw the same way. */

/** Whose turn it is, in the colour of the team playing it. */
export function TurnLabel({ state }: { state: SinDecirloState }) {
    const team = TEAM_LOOK[state.activeTeam];
    return (
        <Eyebrow className={ClassnameHelper.join(team.text, 'tv:text-xl')}>
            {state.tieBreak ? 'Desempate · ' : ''}
            {team.name} · describe {state.describer.name}
        </Eyebrow>
    );
}

export function Clock({ state, size }: { state: SinDecirloState; size?: 'sm' | 'lg' }) {
    return <Countdown endsAt={state.endsAt} totalMs={state.seconds * 1_000} size={size} />;
}

export function Score({ state, myTeam }: { state: SinDecirloState; myTeam?: number }) {
    return (
        <div className="flex shrink-0 flex-wrap justify-center gap-2">
            {TEAMS.map((team) => (
                <Chip
                    key={team}
                    className={ClassnameHelper.join(
                        'text-sm lg:text-base tv:text-2xl',
                        TEAM_LOOK[team].chip,
                        myTeam === team && 'ring-2 ring-current',
                    )}
                >
                    <span className="font-semibold">{TEAM_LOOK[team].name}</span>
                    <span className="font-bold tabular-nums text-white">{state.scores[team]}</span>
                    {state.goal !== null && (
                        <span className="text-xs opacity-70 tv:text-base">/ {state.goal}</span>
                    )}
                </Chip>
            ))}
        </div>
    );
}

/** The card, for the describer and for whoever is watching them. */
export function CardFace({ card, index }: { card: Card; index: number }) {
    const longest = Math.max(...card.word.split(' ').map((part) => part.length));
    return (
        <motion.div
            key={index}
            className="w-full"
            initial={{ scale: 0.94 }}
            animate={{ scale: 1 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
        >
            <Surface tone="solid" className="flex w-full flex-col overflow-hidden text-center">
                <p
                    className={ClassnameHelper.join(
                        'text-balance break-words px-3 py-5 font-extrabold leading-tight text-white short:py-3',
                        longest > 11 || card.word.length > 16 ? 'text-3xl' : 'text-5xl',
                    )}
                >
                    {card.word}
                </p>
                <div className="border-t border-rose-400/30 bg-rose-500/10 px-3 py-3 short:py-2">
                    <p className="sr-only">Palabras prohibidas</p>
                    <ul className="flex flex-col gap-1 text-xl font-bold text-rose-200">
                        {card.forbidden.map((word) => (
                            <li key={word}>{word}</li>
                        ))}
                    </ul>
                </div>
            </Surface>
        </motion.div>
    );
}

/** How the turn is going, without a single word of it: the team is looking. */
export function TurnTally({ state }: { state: SinDecirloState }) {
    const outcomes = outcomesOf(state.plays);
    return (
        <div className="flex w-full flex-col items-center gap-4 short:gap-3">
            <p className="text-4xl font-extrabold text-white short:text-3xl tv:text-7xl">
                {hitsLabel(countOf(outcomes, 'hit'))}
            </p>
            <ul
                aria-label="Cartas del turno"
                className="flex min-h-9 w-full flex-wrap justify-center gap-1.5 tv:min-h-12"
            >
                {outcomes.map((outcome, card) => (
                    <li
                        key={card}
                        className={ClassnameHelper.join(
                            'flex size-9 items-center justify-center rounded-full text-lg font-bold ring-1 ring-inset tv:size-12 tv:text-2xl',
                            OUTCOME_LOOK[outcome].chip,
                        )}
                    >
                        <span aria-hidden="true">{OUTCOME_LOOK[outcome].mark}</span>
                        <span className="sr-only">{OUTCOME_LOOK[outcome].label}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** Every card of the turn. Whoever gets `onChange` can correct it by tapping. */
export function TurnReview({
    state,
    outcomes = state.review.map(({ outcome }) => outcome),
    onChange,
}: {
    state: SinDecirloState;
    /** What this device has already changed, ahead of the public state. */
    outcomes?: Outcome[];
    onChange?: (outcomes: Outcome[]) => void;
}) {
    const points = pointsOf(outcomes);
    return (
        <div className="flex w-full flex-col items-center gap-4 text-center short:gap-3">
            <div>
                <TurnLabel state={state} />
                <p className="mt-1 text-3xl font-extrabold text-white short:text-2xl tv:text-6xl">
                    {signed(points)} {Math.abs(points) === 1 ? 'punto' : 'puntos'}
                </p>
            </div>
            <ul className="grid w-full grid-cols-2 gap-2 tv:grid-cols-3">
                {state.review.map(({ word }, card) => {
                    const outcome = outcomes[card] ?? 'pass';
                    const look = OUTCOME_LOOK[outcome];
                    const className = ClassnameHelper.join(
                        'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm font-semibold ring-1 ring-inset tv:text-2xl',
                        look.chip,
                    );
                    const content = (
                        <>
                            <span aria-hidden="true" className="w-4 shrink-0 text-center text-base">
                                {look.mark}
                            </span>
                            <span className="min-w-0 break-words">{word}</span>
                            <span className="sr-only">, {look.label}</span>
                        </>
                    );
                    return (
                        <li key={word}>
                            {onChange ? (
                                <button
                                    type="button"
                                    onClick={() =>
                                        onChange(
                                            outcomes.map((old, index) =>
                                                index === card ? nextOutcome(old) : old,
                                            ),
                                        )
                                    }
                                    className={ClassnameHelper.join(
                                        className,
                                        'transition hover:brightness-125 active:scale-[0.98]',
                                        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60',
                                    )}
                                >
                                    {content}
                                </button>
                            ) : (
                                <div className={className}>{content}</div>
                            )}
                        </li>
                    );
                })}
            </ul>
            <p className="text-sm text-gray-400 tv:text-xl">
                {onChange
                    ? 'Toca una carta para corregirla: ✓ acertada, » pasada, ✕ ¡alto!'
                    : `¿Algo no cuadra? Que lo corrija ${state.describer.name} o el anfitrión.`}
            </p>
            <Score state={state} />
        </div>
    );
}
