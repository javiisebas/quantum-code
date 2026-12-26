'use client';

import { feedback } from '@/platform/feedback';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChip, PlayerChips } from '@/platform/ui/PlayerChips';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { listNames, votesLabel } from '../_shared/text';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ImpostorState, Role, standings, Truth } from './domain';
import { acc, ROLE_LOOK, WINNER_LOOK } from './look';

/** Pieces both halves of Impostor, the board and every phone, draw the same way. */

export const nameOf = (state: Pick<ImpostorState, 'players'>, seat: number): string =>
    state.players.find((player) => player.seat === seat)?.name ?? '';

/** Everybody still in the hand. */
export const aliveOf = (state: ImpostorState) =>
    state.players.filter((player) => !state.out.some(({ seat }) => seat === player.seat));

/** Who the table is waiting for. A phone leaves its own player out: it knows before the host does. */
export const missingNames = (state: ImpostorState, me?: number): string[] =>
    aliveOf(state)
        .filter((player) => player.seat !== me && !state.ready.includes(player.seat))
        .map((player) => player.name);

export const candidateNames = (state: ImpostorState): string =>
    listNames(
        state.candidates.map((seat) => nameOf(state, seat)),
        'o',
    );

const SUSPENSE_MS = 1_600;

/** False for a beat after `key` changes: time for the whole table to look up. */
export function useSuspense(key: string): boolean {
    const [open, setOpen] = useState<string | null>(null);
    useEffect(() => {
        const timer = window.setTimeout(() => setOpen(key), SUSPENSE_MS);
        return () => window.clearTimeout(timer);
    }, [key]);
    return open === key;
}

const Headline = ({ children }: { children: string }) => (
    <p className="max-w-full text-balance break-words text-3xl font-extrabold text-white short:text-2xl tv:text-6xl">
        {children}
    </p>
);

/** Who has voted; in an open vote, for whom. */
export function Ballot({ state, me }: { state: ImpostorState; me?: number }) {
    const chips: PlayerChip[] = aliveOf(state).map((player) => {
        const vote = state.votes[player.seat];
        return {
            ...player,
            status: state.ready.includes(player.seat) ? 'ready' : 'waiting',
            note: vote === undefined ? undefined : `→ ${nameOf(state, vote)}`,
        };
    });
    return <PlayerChips players={chips} me={me} accentChip={acc.chip} aria-label="Votos" />;
}

/** The ballot once closed: names when it was open, only numbers when it was not. */
function BallotResult({ state, me }: { state: ImpostorState; me?: number }) {
    const chips: PlayerChip[] = state.openVote
        ? state.players
              .filter(({ seat }) => state.votes[seat] !== undefined)
              .map((player) => ({
                  ...player,
                  note: `→ ${nameOf(state, state.votes[player.seat])}`,
              }))
        : state.players
              .filter(({ seat }) => state.counts[seat] !== undefined)
              .sort((a, b) => state.counts[b.seat] - state.counts[a.seat])
              .map((player) => ({ ...player, note: votesLabel(state.counts[player.seat]) }));
    return <PlayerChips players={chips} me={me} accentChip={acc.chip} aria-label="Votos" />;
}

/** The moment of the round: a name first and, a beat later, what they were. */
export function Reveal({ state, me }: { state: ImpostorState; me?: number }) {
    const open = useSuspense(state.nonce);
    const { accused } = state;
    const mine = accused !== null && accused === me;
    // One screen makes the noise, plus the phone it is about.
    const audible = me === undefined || mine;
    useEffect(() => {
        if (open && audible && accused !== null) feedback('reveal');
    }, [open, audible, accused]);

    if (accused === null) {
        return (
            <>
                <Eyebrow className={acc.text}>
                    {state.runoff ? 'Otra vez empate' : 'Votación en blanco'}
                </Eyebrow>
                <Headline>No se va nadie</Headline>
                <BallotResult state={state} me={me} />
                <p className="text-sm text-gray-300 tv:text-xl">
                    Quien se haya librado, que respire. Otra ronda de palabras.
                </p>
            </>
        );
    }

    const role = state.out.find(({ seat }) => seat === accused)?.role ?? 'civilian';
    const look = ROLE_LOOK[role];
    return (
        <>
            <Eyebrow className={acc.text}>La mesa ha hablado</Eyebrow>
            <Headline>{mine ? 'Te vas tú' : `Se va ${nameOf(state, accused)}`}</Headline>
            {/* Holds its height, so nothing jumps when the role lands. */}
            <div
                aria-live="polite"
                className="flex min-h-36 w-full flex-col items-center justify-center gap-2 short:min-h-28 tv:min-h-56"
            >
                {open ? (
                    <motion.div
                        className="flex flex-col items-center gap-2"
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ type: 'spring', stiffness: 280, damping: 16 }}
                    >
                        <span aria-hidden="true" className="text-6xl short:text-5xl tv:text-8xl">
                            {look.emoji}
                        </span>
                        <p
                            className={ClassnameHelper.join(
                                'text-2xl font-extrabold tv:text-5xl',
                                role === 'civilian' ? 'text-amber-300' : acc.text,
                            )}
                        >
                            {mine ? 'Eras' : 'Era'} {look.was}
                        </p>
                    </motion.div>
                ) : (
                    <span aria-hidden="true" className="text-6xl short:text-5xl tv:text-8xl">
                        🥁
                    </span>
                )}
            </div>
            {state.phase === 'guess' && open ? (
                <p className="max-w-md text-balance text-sm text-gray-300 tv:max-w-3xl tv:text-xl">
                    Pero le queda una bala: está escribiendo la palabra de los civiles. Si la
                    acierta, gana.
                </p>
            ) : (
                <BallotResult state={state} me={me} />
            )}
        </>
    );
}

/** What Mr. White said, and whether it was right. */
export function Verdict({ state }: { state: ImpostorState }) {
    const { guess } = state;
    if (!guess) return null;
    return (
        <>
            <Eyebrow className={acc.text}>La última bala de Mr. White</Eyebrow>
            <Headline>{guess.text ? `«${guess.text}»` : 'Se rinde'}</Headline>
            <span aria-hidden="true" className="text-6xl short:text-5xl tv:text-8xl">
                {guess.hit ? '🎯' : '💨'}
            </span>
            <p aria-live="polite" className="text-balance text-lg font-bold text-white tv:text-3xl">
                {guess.hit
                    ? '¡Es la palabra! Mr. White os la ha jugado.'
                    : guess.text
                      ? 'No es la palabra.'
                      : 'Se va con las manos vacías.'}
            </p>
        </>
    );
}

/** Everybody's role and, at the end of a hand, their points. */
export function WhoIsWho({
    state,
    roles,
    gained,
    me,
}: {
    state: ImpostorState;
    roles: Record<number, Role>;
    /** Points of this hand. Without it there is no scoreboard to show yet. */
    gained?: Record<number, number>;
    me?: number;
}) {
    const isOut = (seat: number) => state.out.some((player) => player.seat === seat);
    return (
        <ul aria-label="Quién era quién" className="grid w-full grid-cols-2 gap-2 tv:grid-cols-3">
            {standings(state).map(({ seat, name, score }) => (
                <Surface
                    as="li"
                    key={seat}
                    tone={roles[seat] === 'civilian' ? 'inset' : 'plain'}
                    radius="2xl"
                    className={ClassnameHelper.join(
                        'flex min-w-0 items-center gap-2 px-3 py-1.5 text-left tv:px-5 tv:py-3',
                        roles[seat] !== 'civilian' && acc.highlight,
                    )}
                >
                    <span aria-hidden="true" className="text-xl tv:text-3xl">
                        {ROLE_LOOK[roles[seat]].emoji}
                    </span>
                    <span className="min-w-0 flex-1">
                        <span
                            className={ClassnameHelper.join(
                                'block truncate text-sm font-semibold text-white tv:text-xl',
                                !gained && isOut(seat) && 'text-gray-400 line-through',
                            )}
                        >
                            {name}
                            {seat === me && ' (tú)'}
                        </span>
                        <span className="block truncate text-xs text-gray-400 tv:text-base">
                            {ROLE_LOOK[roles[seat]].label}
                            {gained && gained[seat] > 0 && (
                                <span className={acc.text}> +{gained[seat]}</span>
                            )}
                        </span>
                    </span>
                    {gained && (
                        <span className="shrink-0 font-bold tabular-nums text-white tv:text-2xl">
                            {score}
                            <span className="sr-only"> puntos</span>
                        </span>
                    )}
                </Surface>
            ))}
        </ul>
    );
}

/** The two words, side by side: the question everybody has been holding back. */
export function Words({ truth }: { truth: Truth }) {
    return (
        <dl className="grid w-full grid-cols-2 gap-2">
            {(
                [
                    ['Civiles', truth.civilian],
                    ['Impostores', truth.impostor],
                ] as const
            ).map(([label, word]) => (
                <Surface
                    key={label}
                    tone="inset"
                    radius="2xl"
                    className="min-w-0 px-3 py-2 text-center tv:py-5"
                >
                    <dt className="text-xs text-gray-400 tv:text-lg">{label}</dt>
                    <dd className="break-words text-lg font-extrabold leading-tight text-white tv:text-4xl">
                        {word}
                    </dd>
                </Surface>
            ))}
        </dl>
    );
}

/** How the hand ended and why. */
export function Ending({ state, me }: { state: ImpostorState; me?: number }) {
    const { ending } = state;
    if (!ending) return null;
    const { winner, truth, gained } = ending;
    const { emoji, title } = WINNER_LOOK[winner];
    const won = me !== undefined && gained[me] > 0;
    const why =
        winner === 'civilians'
            ? 'No queda ni un infiltrado en la mesa.'
            : winner === 'impostors'
              ? 'Ya son tantos como los civiles.'
              : state.guess?.hit
                ? 'Ha adivinado la palabra de los civiles.'
                : 'Ha llegado al final sin palabra y sin que lo pillarais.';
    return (
        <>
            {(me === undefined || won) && (
                <ConfettiBurst key={state.deal} colors={acc.confetti} intensity="round" />
            )}
            <div className="flex w-full flex-col items-center gap-1">
                {me === undefined ? (
                    <span aria-hidden="true" className="text-6xl short:text-4xl tv:text-7xl">
                        {emoji}
                    </span>
                ) : (
                    <Eyebrow className={won ? acc.text : undefined}>
                        {won ? `Has ganado · +${gained[me]}` : 'Esta vez no'}
                    </Eyebrow>
                )}
                <Headline>{title}</Headline>
                <p className="text-balance text-sm text-gray-300 tv:text-xl">{why}</p>
            </div>
            <Words truth={truth} />
            <WhoIsWho state={state} roles={truth.roles} gained={gained} me={me} />
        </>
    );
}
