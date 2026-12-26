'use client';

import { Chip } from '@/platform/ui/Chip';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { useCue } from '../_shared/live/use-cue';
import { listNames, votesLabel } from '../_shared/text';
import { Beat, ChispasState, revealBeats, RevealedAnswer, revealLength } from './domain';
import { acc } from './look';
import { usePassed } from './use-passed';

/** Pieces both halves of Chispas, the shared board and every phone, draw the same way. */

export const nameOf = (state: ChispasState, seat: number): string =>
    state.players.find((player) => player.seat === seat)?.name ?? '';

export const isDouble = (state: ChispasState): boolean => state.round === state.totalRounds;

/** What the table is doing, whether it is worth double, and how long is left. */
export function PhaseLine({ state, children }: { state: ChispasState; children: string }) {
    return (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <Eyebrow className={ClassnameHelper.join(acc.text, 'tv:text-lg')}>{children}</Eyebrow>
            {isDouble(state) && (
                <Chip className={ClassnameHelper.join(acc.chip, 'tv:text-base')}>
                    Última: vale doble
                </Chip>
            )}
            {state.endsAt !== null && (
                <Countdown endsAt={state.endsAt} totalMs={state.seconds * 1_000} />
            )}
        </div>
    );
}

/** «Ya han escrito 3 de 5». */
export const progressLabel = (state: ChispasState, done: number): string => {
    const total = state.players.length;
    if (done >= total) return '¡Estáis todos!';
    const verb = state.phase === 'write' ? 'escrito' : 'votado';
    if (done === 0) return `Todavía no ha ${verb} nadie`;
    return `Ya ${done === 1 ? 'ha' : 'han'} ${verb} ${done} de ${total}`;
};

/** Who is done: the waiting has names, so the table does the hurrying. */
export function Progress({ state, me }: { state: ChispasState; me?: number }) {
    const { players, ready, writing, away } = state;
    // This phone knows it is done before the host does: don't leave it waiting.
    const done = new Set(me === undefined ? ready : [...ready, me]);
    return (
        <div className="flex w-full shrink-0 flex-col items-center gap-2">
            <p role="status" className="text-sm font-medium text-gray-300 tv:text-xl">
                {progressLabel(state, done.size)}
            </p>
            <PlayerChips
                players={players.map(({ seat, name }) => ({
                    seat,
                    name,
                    status: done.has(seat) ? 'ready' : 'waiting',
                    note: done.has(seat)
                        ? undefined
                        : writing.includes(seat)
                          ? '✍️'
                          : away.includes(seat)
                            ? '💤'
                            : undefined,
                }))}
                me={me}
                accentChip={acc.chip}
            />
        </div>
    );
}

/** How far the staged reveal has got. The same clock moves every screen in the room. */
export function useReveal(state: ChispasState): {
    beat: Beat | null;
    index: number;
    done: boolean;
} {
    const beats = useMemo(() => revealBeats(state.result), [state.result]);
    const start = state.revealAt;
    const passed = usePassed(
        start === null
            ? []
            : [...beats.map((beat) => start + beat.at), start + revealLength(beats)],
    );
    const done = state.phase === 'reveal' && (start === null || passed > beats.length);
    const index = done ? beats.length - 1 : Math.min(passed, beats.length) - 1;
    return { beat: beats[index] ?? null, index, done };
}

const SPRING = { type: 'spring', stiffness: 280, damping: 20 } as const;

/** One answer on stage: the joke first, then what it got, then whose it was. */
function AnswerCard({
    state,
    answer,
    authors,
    winner,
    crowded,
}: {
    state: ChispasState;
    answer: RevealedAnswer;
    authors: boolean;
    winner: boolean;
    /** Sharing the stage with a tie. */
    crowded: boolean;
}) {
    return (
        <motion.li
            className="w-full"
            initial={{ opacity: 0, scale: 0.9, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={SPRING}
        >
            <Surface
                tone={winner ? 'plain' : 'panel'}
                className={ClassnameHelper.join(
                    'flex h-full w-full flex-col items-center justify-center gap-3 p-5 text-center tv:gap-5 tv:p-8 short:gap-2 short:p-4',
                    winner && acc.highlight,
                )}
            >
                <p
                    className={ClassnameHelper.join(
                        'w-full text-balance break-words font-extrabold text-white',
                        crowded
                            ? 'text-lg sm:text-2xl tv:text-4xl'
                            : 'text-2xl sm:text-4xl tv:text-6xl',
                    )}
                >
                    {answer.text}
                </p>
                {answer.votes.length > 0 && (
                    <ul
                        aria-label={votesLabel(answer.votes.length)}
                        className="flex flex-wrap justify-center gap-1.5"
                    >
                        {answer.votes.map(({ seat, points }) => (
                            <li key={seat}>
                                <Chip className="tv:text-base">
                                    {nameOf(state, seat)}
                                    <span className="font-bold text-white">+{points}</span>
                                </Chip>
                            </li>
                        ))}
                    </ul>
                )}
                {/* Holds its line while the name is a secret, so nothing jumps when it lands. */}
                <div className="flex min-h-9 flex-wrap items-center justify-center gap-x-3 gap-y-1 tv:min-h-14">
                    {authors ? (
                        <motion.p
                            className={ClassnameHelper.join(
                                'text-xl font-bold tv:text-4xl',
                                winner ? acc.text : 'text-gray-200',
                            )}
                            initial={{ opacity: 0, scale: 0.7 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={SPRING}
                        >
                            {listNames(answer.seats.map((seat) => nameOf(state, seat)))}
                            {answer.gained > 0 && (
                                <span className="text-white">
                                    {' '}
                                    +{answer.gained}
                                    {answer.seats.length > 1 && ' por cabeza'}
                                </span>
                            )}
                        </motion.p>
                    ) : (
                        <p className="text-base text-gray-400 tv:text-2xl">¿De quién es?</p>
                    )}
                    {authors && answer.spark && (
                        <motion.span
                            initial={{ opacity: 0, scale: 2, rotate: -12 }}
                            animate={{ opacity: 1, scale: 1, rotate: -3 }}
                            transition={{ ...SPRING, delay: 0.25 }}
                        >
                            <Chip
                                className={ClassnameHelper.join(
                                    acc.solidButton,
                                    'text-sm font-extrabold ring-0 tv:text-2xl',
                                )}
                            >
                                ⚡ ¡Chispazo!
                            </Chip>
                        </motion.span>
                    )}
                </div>
            </Surface>
        </motion.li>
    );
}

/** The payoff, from the least voted to the best, one thing at a time. */
export function RevealStage({ state, me }: { state: ChispasState; me?: number }) {
    const { beat, index, done } = useReveal(state);
    const onBoard = me === undefined;
    const answers = beat ? state.result.filter(({ id }) => beat.ids.includes(id)) : [];
    const climax = beat !== null && beat.winners && beat.authors;
    const mineWon = me !== undefined && answers.some(({ seats }) => seats.includes(me));
    useCue('reveal', onBoard && beat !== null && !beat.authors, index);
    useCue('success', climax && (onBoard || mineWon), state.nonce);

    if (state.result.length === 0) {
        return (
            <Message emoji="🦗" title="Ni una respuesta">
                Se oyen los grillos. A por la siguiente.
            </Message>
        );
    }
    if (!beat) {
        return (
            <Message emoji="🥁" title="Recuento de votos">
                {state.prompt}
            </Message>
        );
    }

    if (!beat.winners && beat.authors && answers.every(({ points }) => points === 0)) {
        return (
            <div className="flex w-full flex-col items-center gap-3 tv:gap-6">
                <Eyebrow className="tv:text-lg">
                    {done ? 'Nadie se ha llevado ni un voto' : 'Se quedan sin votos'}
                </Eyebrow>
                <ul className="flex w-full flex-col gap-2 tv:gap-3">
                    {answers.map(({ id, text, seats }, position) => (
                        <motion.li
                            key={id}
                            initial={{ opacity: 0, x: -12 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: position * 0.12 }}
                            className="flex flex-wrap items-baseline justify-center gap-x-2 text-center"
                        >
                            <span className="min-w-0 break-words font-semibold text-gray-200 tv:text-3xl">
                                {text}
                            </span>
                            <span className="text-sm text-gray-400 tv:text-xl">
                                {listNames(seats.map((seat) => nameOf(state, seat)))}
                            </span>
                        </motion.li>
                    ))}
                </ul>
            </div>
        );
    }

    const unopposed = state.result.length === 1;
    const tied = beat.winners && answers.length > 1;
    return (
        <div className="flex w-full flex-col items-center gap-3 tv:gap-6">
            {climax && !unopposed && (onBoard || mineWon) && (
                <ConfettiBurst key={state.nonce} colors={acc.confetti} intensity="round" />
            )}
            <p className="text-balance text-center text-sm text-gray-300 tv:text-2xl">
                {state.prompt}
            </p>
            <Eyebrow className={ClassnameHelper.join('tv:text-lg', beat.winners && acc.text)}>
                {unopposed
                    ? answers[0].seats.length > 1
                        ? '¡Habéis escrito lo mismo!'
                        : 'Sin rival, gana sin votación'
                    : tied
                      ? 'Empate en lo más alto'
                      : beat.winners
                        ? 'La más votada'
                        : votesLabel(answers[0]?.votes.length ?? 0)}
            </Eyebrow>
            <ul
                className={ClassnameHelper.join(
                    'grid w-full gap-3 tv:gap-5',
                    tied && 'sm:grid-cols-2',
                )}
            >
                {answers.map((answer) => (
                    <AnswerCard
                        key={answer.id}
                        state={state}
                        answer={answer}
                        authors={beat.authors}
                        winner={beat.winners}
                        crowded={tied}
                    />
                ))}
            </ul>
        </div>
    );
}

export function Message({
    emoji,
    title,
    children,
}: {
    emoji: string;
    title: string;
    children: string;
}) {
    return (
        <div className="flex flex-col items-center gap-3 text-center tv:gap-6">
            <span aria-hidden="true" className="text-6xl tv:text-8xl short:text-5xl">
                {emoji}
            </span>
            <p className="text-balance text-2xl font-extrabold text-white tv:text-6xl">{title}</p>
            <p className="max-w-3xl text-balance text-sm text-gray-300 tv:text-2xl">{children}</p>
        </div>
    );
}

/** The one line the table will repeat tomorrow. */
export function BestAnswerLine({ state }: { state: ChispasState }) {
    if (!state.best) return null;
    const { prompt, text, seats } = state.best;
    return (
        <Surface
            tone="inset"
            radius="2xl"
            className="w-full max-w-md shrink-0 px-4 py-3 text-center tv:max-w-2xl"
        >
            <Eyebrow>La frase de la partida</Eyebrow>
            <p className="mt-1 text-xs text-gray-400 tv:text-base">{prompt}</p>
            <p className="text-balance break-words font-bold text-white tv:text-2xl">
                «{text}»{' '}
                <span className={acc.text}>
                    {listNames(seats.map((seat) => nameOf(state, seat)))}
                </span>
            </p>
        </Surface>
    );
}
