'use client';

import { Chip } from '@/platform/ui/Chip';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import type { LivePlayer } from '../_shared/live/live-session';
import { hitsLabel, listNames } from '../_shared/text';
import {
    bestClashes,
    cardsSpent,
    type Clue,
    type Entry,
    giversOf,
    hitsOf,
    type Outcome,
    type PistaState,
    ratingFor,
} from './domain';
import { acc, nameOf, OUTCOME_LOOK } from './look';

/** How the team is doing: the cards played, the ones a miss took away and the ones left. */
export function Track({ track, cards }: { track: Outcome[]; cards: number }) {
    const marks = track
        .flatMap((outcome) => [OUTCOME_LOOK[outcome].icon, ...(outcome === 'miss' ? ['✖️'] : [])])
        .slice(0, cards);
    const left = cards - cardsSpent(track, cards);
    return (
        <div className="flex shrink-0 flex-col items-center gap-1.5">
            <p aria-hidden="true" className="flex flex-wrap items-center justify-center gap-1.5">
                {marks.map((mark, index) => (
                    <span key={index} className="text-base leading-none tv:text-2xl">
                        {mark}
                    </span>
                ))}
                {Array.from({ length: left }, (_, index) => (
                    <span
                        key={`left-${index}`}
                        className="size-3 rounded-full ring-1 ring-inset ring-white/30 tv:size-5"
                    />
                ))}
            </p>
            <p className="text-sm text-gray-300 tv:text-xl">
                {hitsLabel(hitsOf(track))}
                {left > 0 && ` · ${left === 1 ? 'queda 1 carta' : `quedan ${left} cartas`}`}
            </p>
        </div>
    );
}

/** The clues that survived, as the guesser gets them. */
export function ClueCards({
    clues,
    players,
}: {
    clues: PistaState['clues'];
    players: LivePlayer[];
}) {
    return (
        <ul className="flex w-full flex-wrap justify-center gap-2 tv:gap-5">
            {clues.map(({ seat, text }, index) => (
                <motion.li
                    key={`${seat}-${text}`}
                    initial={{ opacity: 0, y: 12, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                        delay: index * 0.12,
                        type: 'spring',
                        stiffness: 260,
                        damping: 20,
                    }}
                    className={ClassnameHelper.join(
                        'min-w-[8.5rem] max-w-full rounded-2xl px-4 py-3 ring-1 ring-inset short:py-2 tv:px-8 tv:py-6',
                        acc.highlight,
                    )}
                >
                    <span className="block break-words text-xl font-extrabold text-white short:text-lg tv:text-5xl">
                        {text}
                    </span>
                    <span className="block truncate text-xs text-gray-300 tv:mt-2 tv:text-xl">
                        {nameOf(players, seat)}
                    </span>
                </motion.li>
            ))}
        </ul>
    );
}

/** Every clue of a finished card, the fallen ones struck out. */
function AllClues({ clues, players }: { clues: Clue[]; players: LivePlayer[] }) {
    return (
        <ul className="flex w-full flex-wrap justify-center gap-2">
            {clues.map(({ id, seat, text, kept }) => (
                <li key={id} className="max-w-full">
                    <Chip
                        className={ClassnameHelper.join(
                            'max-w-full py-1.5 text-sm short:py-1 tv:px-5 tv:text-xl',
                            kept ? acc.chip : 'text-gray-400',
                        )}
                    >
                        <span
                            className={ClassnameHelper.join(
                                'min-w-0 truncate font-bold',
                                !kept && 'line-through',
                            )}
                        >
                            {text}
                        </span>
                        {!kept && <span className="sr-only">, anulada</span>}
                        <span className="max-w-[6rem] shrink-0 truncate font-normal opacity-80">
                            {nameOf(players, seat)}
                        </span>
                    </Chip>
                </li>
            ))}
        </ul>
    );
}

/** Something to talk about while the clues are being written. */
export function LastCard({ entry, players }: { entry: Entry; players: LivePlayer[] }) {
    const { icon, spoken } = OUTCOME_LOOK[entry.outcome];
    return (
        <Surface
            tone="inset"
            radius="2xl"
            className="flex w-full flex-col gap-3 p-4 short:gap-2 short:p-3"
        >
            <Eyebrow>La carta anterior</Eyebrow>
            <p className="break-words text-lg font-bold text-white tv:text-3xl">
                {entry.word} <span aria-hidden="true">{icon}</span>
                <span className="sr-only">, {spoken}</span>
            </p>
            <AllClues clues={entry.clues} players={players} />
        </Surface>
    );
}

/** Who the table is waiting for. */
export function Progress({ state, me }: { state: PistaState; me?: number }) {
    return (
        <PlayerChips
            aria-label="Quién ha terminado"
            players={giversOf(state).map(({ seat, name }) => ({
                seat,
                name,
                status: state.ready.includes(seat) ? 'ready' : 'waiting',
            }))}
            me={me}
            accentChip={acc.chip}
        />
    );
}

/** How a card ended. The same on the board and on every phone. */
export function Result({ state, me }: { state: PistaState; me?: number }) {
    const { last: entry, players, track, cards } = state;
    if (!entry) return null;
    const { outcome } = entry;
    const who = entry.guesser === me ? 'Has' : `${nameOf(players, entry.guesser)} ha`;
    const wasLast = track.length + track.filter((past) => past === 'miss').length > cards;
    return (
        <>
            {outcome === 'hit' && <ConfettiBurst colors={acc.confetti} intensity="round" />}
            <motion.div
                key={outcome}
                className="w-full"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            >
                <p className="text-lg font-bold text-gray-200 tv:text-3xl">
                    <span aria-hidden="true">{OUTCOME_LOOK[outcome].icon}</span>{' '}
                    {OUTCOME_LOOK[outcome].title}
                </p>
                <h2
                    className={ClassnameHelper.join(
                        'mt-1 break-words text-4xl font-extrabold short:text-3xl tv:text-8xl',
                        acc.text,
                    )}
                >
                    {entry.word}
                </h2>
            </motion.div>
            <p className="text-balance text-sm text-gray-300 tv:text-2xl">
                {outcome === 'blank' ? (
                    'Mentes gemelas, pistas a la basura. No cuesta nada.'
                ) : outcome === 'pass' ? (
                    `${who} preferido no arriesgar. No cuesta nada.`
                ) : (
                    <>
                        {who} dicho <strong className="text-white">«{entry.guess}»</strong>.{' '}
                        {entry.forgiven && 'La mesa lo da por bueno.'}
                        {outcome === 'miss' &&
                            (wasLast
                                ? 'Era la última carta.'
                                : 'Se lleva por delante la carta siguiente.')}
                    </>
                )}
            </p>
            <AllClues clues={entry.clues} players={players} />
            <Track track={track} cards={cards} />
        </>
    );
}

/** The end: how good a team they are, every card, and the clues that several people had at once. */
export function Final({ state, controls }: { state: PistaState; controls?: ReactNode }) {
    const { history, players, cards, track } = state;
    const hits = hitsOf(track);
    const rating = ratingFor(hits, cards);
    const clashes = bestClashes(history, 5);
    return (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-5 text-center short:gap-3">
            {hits > 0 && <ConfettiBurst colors={acc.confetti} intensity="final" />}
            <motion.div
                className="shrink-0"
                initial={{ opacity: 0, scale: 0.85, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            >
                <p className="text-6xl font-extrabold text-white short:text-5xl tv:text-8xl">
                    {hits}
                    <span className="text-2xl text-gray-400 tv:text-4xl"> de {cards}</span>
                </p>
                <h1
                    className={ClassnameHelper.join(
                        'mt-1 text-3xl font-extrabold short:text-2xl tv:text-5xl',
                        acc.text,
                    )}
                >
                    {rating.title}
                </h1>
                <p className="mt-1 text-balance text-sm text-gray-300 tv:text-2xl">{rating.text}</p>
            </motion.div>
            <div className="flex min-h-0 w-full flex-1 flex-col gap-3 overflow-y-auto text-left tv:flex-row tv:items-start tv:gap-6">
                {clashes.length > 0 && (
                    <Surface className="w-full shrink-0 p-4 tv:flex-1 tv:shrink">
                        <Eyebrow as="h2">Mentes gemelas</Eyebrow>
                        <ul className="mt-2 flex flex-col gap-2">
                            {clashes.map(({ word, text, seats }) => (
                                <li
                                    key={`${word}-${text}`}
                                    className="text-sm text-gray-300 tv:text-xl"
                                >
                                    <strong className="text-white">«{text}»</strong> para {word}:{' '}
                                    {listNames(seats.map((seat) => nameOf(players, seat)))}
                                </li>
                            ))}
                        </ul>
                    </Surface>
                )}
                <Surface className="w-full shrink-0 p-4 tv:flex-1 tv:shrink">
                    <Eyebrow as="h2">Carta a carta</Eyebrow>
                    <ul className="mt-2 flex flex-col gap-2">
                        {history.map((entry, index) => (
                            <li
                                key={index}
                                className="flex items-baseline gap-2 text-sm text-gray-300 tv:text-xl"
                            >
                                <span aria-hidden="true">{OUTCOME_LOOK[entry.outcome].icon}</span>
                                <span className="sr-only">
                                    {OUTCOME_LOOK[entry.outcome].spoken}:
                                </span>
                                <span className="min-w-0 flex-1 break-words">
                                    <strong className="text-white">{entry.word}</strong>
                                    {entry.guess &&
                                        entry.guess !== entry.word &&
                                        ` · «${entry.guess}»`}
                                </span>
                                <span className="max-w-[7rem] shrink-0 truncate text-gray-400">
                                    {nameOf(players, entry.guesser)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </Surface>
            </div>
            {controls}
        </div>
    );
}
