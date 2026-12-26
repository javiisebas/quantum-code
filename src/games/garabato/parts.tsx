'use client';

import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { BiSolidHeart } from 'react-icons/bi';
import { useCue } from '../_shared/live/use-cue';
import { listNames, pointsLabel } from '../_shared/text';
import { countOf, Favourite, GarabatoState, Option, standings } from './domain';
import { SketchView } from './Drawing';
import { acc } from './look';

/** Pieces the shared board and every phone draw the same way. */

export const nameOf = (state: Pick<GarabatoState, 'players'>, seat: number): string =>
    state.players.find((player) => player.seat === seat)?.name ?? '';

const namesOf = (state: GarabatoState, seats: number[]): string =>
    listNames(seats.map((seat) => nameOf(state, seat)));

/** Whose drawing it is, how many are left this round, and the clock. */
export function SketchLabel({ state }: { state: GarabatoState }) {
    if (!state.sketch) return null;
    const { artist, index, count } = state.sketch;
    return (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <Eyebrow className={ClassnameHelper.join(acc.text, 'tv:text-lg')}>
                Obra de {nameOf(state, artist)} · {index} de {count}
            </Eyebrow>
            <Clock state={state} />
        </div>
    );
}

export function Clock({ state, size }: { state: GarabatoState; size?: 'sm' | 'lg' }) {
    return state.endsAt === null ? null : (
        <Countdown endsAt={state.endsAt} totalMs={state.clockMs} size={size} />
    );
}

/** The drawing on show. It is painted live the first time it comes out, when it needs a title. */
export function ShownSketch({ state, className }: { state: GarabatoState; className: string }) {
    if (!state.sketch) return null;
    const { id, artist, strokes } = state.sketch;
    return (
        <SketchView
            key={id}
            strokes={strokes}
            label={`Dibujo de ${nameOf(state, artist)}`}
            animate={state.phase === 'title'}
            className={className}
        />
    );
}

/** Who has done their part, and who is keeping the table waiting. */
export function Waiting({ state, me }: { state: GarabatoState; me?: number }) {
    const players = state.players.filter(
        ({ seat }) => state.phase === 'draw' || seat !== state.sketch?.artist,
    );
    return (
        <PlayerChips
            accentChip={acc.chip}
            me={me}
            players={players.map((player) => ({
                ...player,
                status: state.ready.includes(player.seat)
                    ? 'ready'
                    : state.away.includes(player.seat)
                      ? 'out'
                      : 'waiting',
            }))}
        />
    );
}

function Score({ state, me }: { state: GarabatoState; me?: number }) {
    return (
        <PlayerChips
            aria-label="Marcador"
            accentChip={acc.chip}
            me={me}
            players={standings(state).map(({ id, name, score }) => ({
                seat: id,
                name,
                note: String(score),
            }))}
        />
    );
}

const ROW_SECONDS = 0.45;
const MAX_WAIT_SECONDS = 3;

/** Seconds before false title number `index` shows up. */
const delayOf = (index: number, count: number): number =>
    index * Math.min(ROW_SECONDS, MAX_WAIT_SECONDS / Math.max(1, count));

/** Who wrote what and who believed it, one by one; then the real title and what it was worth. */
export function Reveal({ state, me }: { state: GarabatoState; me?: number }) {
    const { reveal, sketch } = state;
    const fakes = (reveal?.options ?? [])
        .filter((option) => !option.real)
        .sort((a, b) => countOf(reveal?.votes ?? {}, a.id) - countOf(reveal?.votes ?? {}, b.id));
    const [solved, setSolved] = useState(false);
    const suspense = delayOf(fakes.length, fakes.length) + 0.6;
    useEffect(() => {
        const timer = window.setTimeout(() => setSolved(true), suspense * 1_000);
        return () => window.clearTimeout(timer);
    }, [suspense]);
    useCue('reveal', solved, state.nonce);

    const real = reveal?.options.find((option) => option.real);
    if (!reveal || !sketch || !real) return null;
    const believersOf = (option: Option) =>
        Object.keys(reveal.votes)
            .map(Number)
            .filter((seat) => reveal.votes[seat] === option.id);
    const finders = believersOf(real);

    return (
        <div className="flex w-full flex-col items-center gap-3 tv:grid tv:grid-cols-2 tv:gap-8">
            <div className="flex w-full flex-col items-center gap-2">
                <ShownSketch state={state} className="w-[min(100%,24dvh)] tv:w-[min(100%,50dvh)]" />
                {/* It keeps its height, so nothing jumps when the title lands. */}
                <div className="flex min-h-24 flex-col items-center justify-center">
                    {solved ? (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.85 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                        >
                            <Eyebrow>
                                El de verdad
                                <Hearts count={countOf(reveal.likes, real.id)} />
                            </Eyebrow>
                            <p
                                className={ClassnameHelper.join(
                                    'text-balance break-words text-xl font-extrabold tv:text-4xl',
                                    acc.text,
                                )}
                            >
                                {real.text}
                            </p>
                            <p className="text-sm text-gray-300 tv:text-xl">
                                {finders.length > 0
                                    ? `Lo ${finders.length > 1 ? 'han' : 'ha'} pillado ${namesOf(state, finders)}`
                                    : `No lo ha pillado nadie. Bravo, ${nameOf(state, sketch.artist)}.`}
                            </p>
                            {me !== undefined && <Gained points={reveal.gained[me] ?? 0} />}
                        </motion.div>
                    ) : (
                        <p className="text-lg font-bold text-gray-300 tv:text-3xl">
                            ¿Y el de verdad era…?
                        </p>
                    )}
                </div>
            </div>
            <ul className="flex w-full flex-col gap-2">
                {fakes.map((option, index) => (
                    <motion.li
                        key={option.id}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: delayOf(index, fakes.length), duration: 0.3 }}
                    >
                        <FakeTitle
                            option={option}
                            author={
                                option.authors.length > 0
                                    ? namesOf(state, option.authors)
                                    : 'Relleno de la casa'
                            }
                            believers={namesOf(state, believersOf(option))}
                            hearts={countOf(reveal.likes, option.id)}
                            isMine={me !== undefined && option.authors.includes(me)}
                        />
                    </motion.li>
                ))}
            </ul>
            {/* The new score would give the answer away. */}
            <div className={ClassnameHelper.join('w-full tv:col-span-2', !solved && 'invisible')}>
                <Score state={state} me={me} />
            </div>
        </div>
    );
}

function Gained({ points }: { points: number }) {
    return (
        <p className="mt-1 font-bold text-white">
            {points > 0 ? `Te llevas ${pointsLabel(points)}` : 'Esta vez no rascas nada'}
        </p>
    );
}

function FakeTitle({
    option,
    author,
    believers,
    hearts,
    isMine,
}: {
    option: Option;
    author: string;
    believers: string;
    hearts: number;
    isMine: boolean;
}) {
    return (
        <Surface
            tone={isMine ? 'plain' : 'inset'}
            radius="xl"
            className={ClassnameHelper.join('px-3 py-2 text-left', isMine && acc.highlight)}
        >
            <p className="flex items-start justify-between gap-2 font-semibold text-white tv:text-2xl">
                <span className="min-w-0 break-words">{option.text}</span>
                <Hearts count={hearts} />
            </p>
            <p className="text-sm text-gray-400 tv:text-lg">
                {author}
                {believers && <span className="text-gray-200"> · Ha colado con {believers}</span>}
            </p>
        </Surface>
    );
}

function Hearts({ count }: { count: number }) {
    if (count === 0) return null;
    return (
        <span className="ml-2 inline-flex shrink-0 items-center gap-1 text-sm font-bold text-rose-300">
            <BiSolidHeart aria-hidden="true" />
            {count}
            <span className="sr-only">{count === 1 ? 'corazón' : 'corazones'}</span>
        </span>
    );
}

/** The title that got most hearts in the whole game. */
export function FavouriteTitle({
    state,
    favourite,
}: {
    state: GarabatoState;
    favourite: Favourite;
}) {
    return (
        <Surface tone="inset" radius="2xl" className="w-full max-w-md shrink-0 px-4 py-2">
            <Eyebrow>
                El título más querido
                <Hearts count={favourite.likes} />
            </Eyebrow>
            <p className="break-words font-semibold text-white">«{favourite.title}»</p>
            <p className="text-sm text-gray-400">de {namesOf(state, favourite.authors)}</p>
        </Surface>
    );
}
