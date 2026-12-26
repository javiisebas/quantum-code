'use client';

import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChip, PlayerChips } from '@/platform/ui/PlayerChips';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import {
    BombaState,
    BOOM_MS,
    isAway,
    isOut,
    isOver,
    livesOf,
    Mode,
    nameOf,
    openerOf,
    Prompt,
    READY_MS,
    tempoOf,
} from './domain';
import { acc, markOf } from './look';
import { Place, placeLabel } from './syllables';

/** Pieces that the shared board and every phone draw the same way. */

/** Shakes at the pace it ticks: it moves with every hand-over and says nothing about the fuse. */
export function Bomb({ state, className }: { state: BombaState; className: string }) {
    const tempo = tempoOf(state.nonce, state.pass);
    return (
        <motion.span
            key={state.pass}
            aria-hidden="true"
            className={ClassnameHelper.join(
                'inline-block shrink-0 leading-none drop-shadow-[0_0_35px_rgba(249,115,22,0.45)]',
                className,
            )}
            animate={{ rotate: [-9, 9, -9], scale: [1, 1.09, 1] }}
            transition={{ duration: (tempo * 2) / 1000, repeat: Infinity, ease: 'easeInOut' }}
        >
            💣
        </motion.span>
    );
}

const SHAPE: Record<Place, (text: string) => string> = {
    start: (text) => `${text}…`,
    end: (text) => `…${text}`,
    inside: (text) => `…${text}…`,
};

/** What has to be said. The biggest thing on the board after the name of whoever has to say it. */
export function PromptBlock({ prompt }: { prompt: Prompt }) {
    return (
        <div className="flex w-full flex-col gap-1">
            <Eyebrow className="tv:text-lg">
                {prompt.kind === 'category' ? 'Di en voz alta' : placeLabel(prompt.place)}
            </Eyebrow>
            <p
                className={ClassnameHelper.join(
                    'text-balance break-words font-extrabold leading-tight text-white',
                    prompt.kind === 'category'
                        ? 'text-3xl short:text-2xl tv:text-6xl'
                        : 'text-5xl tracking-wide short:text-4xl tv:text-8xl',
                )}
            >
                {prompt.kind === 'category' ? prompt.text : SHAPE[prompt.place](prompt.text)}
            </p>
        </div>
    );
}

/** The table in passing order, with who has the bomb and what each one has left. */
export function Crew({ state, me }: { state: BombaState; me?: number }) {
    const lit = state.phase === 'ready' || state.phase === 'playing';
    return (
        <PlayerChips
            accentChip={acc.chip}
            me={me}
            aria-label="Orden en que pasa la bomba"
            players={state.players.map(({ seat, name }): PlayerChip => {
                if (isOut(state, seat)) return { seat, name, status: 'out' };
                if (isAway(state, seat)) return { seat, name, note: 'ausente' };
                return {
                    seat,
                    name,
                    status: lit && seat === state.holder ? 'active' : undefined,
                    note: markOf(state, seat),
                };
            })}
        />
    );
}

const RULE: Record<Mode, string> = {
    classic: 'Saldrá una categoría. Con la bomba en la mano, di algo que encaje',
    syllable: 'Saldrá una sílaba. Con la bomba en la mano, di una palabra que la lleve',
    mix: 'Saldrá una categoría o una sílaba. Con la bomba en la mano, di algo que valga',
};

/** The few seconds before the first bomb: all the rules anybody needs, and who goes first. */
export function Ready({ state, me }: { state: BombaState; me?: number }) {
    const { mode, lives, rounds } = state.rules;
    return (
        <>
            <div className="flex flex-col gap-1">
                <Eyebrow className={ClassnameHelper.join(acc.text, 'tv:text-lg')}>
                    Preparaos
                </Eyebrow>
                <h2 className="text-balance break-words text-4xl font-extrabold text-white short:text-3xl tv:text-7xl">
                    {state.holder === me ? 'Empiezas tú' : `Empieza ${nameOf(state, state.holder)}`}
                </h2>
            </div>
            <Countdown endsAt={state.nextAt} totalMs={READY_MS} size="lg" />
            <p className="max-w-md text-balance text-base text-gray-300 tv:max-w-3xl tv:text-2xl">
                {RULE[mode]}, sin repetir, y pulsa «¡Pasar!».{' '}
                {lives !== null
                    ? `${lives === 1 ? 'Una vida' : `${lives} vidas`} por cabeza: gana quien quede en pie.`
                    : `A ${rounds} rondas: gana quien menos bombazos se lleve.`}
            </p>
        </>
    );
}

/** It blew up. Who was hit, what it costs them, and what comes next without anybody asking. */
export function Boom({ state, me }: { state: BombaState; me?: number }) {
    const victim = state.holder;
    const name = nameOf(state, victim);
    const mine = victim === me;
    const lives = livesOf(state, victim);
    const over = isOver(state);
    const opener = openerOf(state, victim);
    return (
        <>
            <div className="relative flex size-28 shrink-0 items-center justify-center short:size-20 tv:size-40">
                <motion.span
                    key={`wave-${state.pass}`}
                    aria-hidden="true"
                    className={ClassnameHelper.join(
                        'absolute inset-0 rounded-full ring-1 ring-inset',
                        acc.highlight,
                    )}
                    initial={{ scale: 0.3, opacity: 1 }}
                    animate={{ scale: 2.6, opacity: 0 }}
                    transition={{ duration: 0.9, ease: 'easeOut' }}
                />
                <motion.span
                    key={state.pass}
                    aria-hidden="true"
                    className="text-7xl leading-none short:text-6xl tv:text-9xl"
                    initial={{ scale: 0.2, rotate: -25 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 12 }}
                >
                    💥
                </motion.span>
            </div>
            <div className="flex flex-col gap-2" role="status">
                {state.refused && (
                    <Eyebrow className={ClassnameHelper.join(acc.text, 'tv:text-lg')}>
                        No valía: el bombazo vuelve
                    </Eyebrow>
                )}
                <p className="text-balance break-words text-3xl font-extrabold text-white short:text-2xl tv:text-7xl">
                    {mine ? '¡Te ha explotado a ti!' : `¡Le ha explotado a ${name}!`}
                </p>
                {lives !== null && (
                    <p className="text-base text-gray-300 tv:text-2xl">
                        {lives === 0
                            ? mine
                                ? 'Te quedas fuera.'
                                : 'Se queda fuera.'
                            : `${mine ? 'Te' : 'Le'} ${lives === 1 ? 'queda 1 vida' : `quedan ${lives} vidas`}.`}
                    </p>
                )}
            </div>
            <Crew state={state} me={me} />
            {over ? (
                <p className="text-sm font-semibold text-gray-300 tv:text-xl">
                    Y hasta aquí. Ahora, el recuento de daños…
                </p>
            ) : (
                <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-gray-300 tv:text-xl">
                    <span>
                        {opener === me ? 'Empiezas tú' : `Empieza ${nameOf(state, opener)}`} en
                    </span>
                    <Countdown endsAt={state.nextAt} totalMs={BOOM_MS} />
                </div>
            )}
        </>
    );
}
