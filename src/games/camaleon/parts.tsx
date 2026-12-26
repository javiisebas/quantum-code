'use client';

import { feedback } from '@/platform/feedback';
import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { ClassnameHelper } from '@/platform/util/classnames';
import { listNames } from '../_shared/text';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Board, type CellMark } from './Board';
import { accusedOf, type CamaleonState, standings } from './domain';
import { acc } from './look';

/** Pieces that the shared board and every phone draw the same way. */

export const nameOf = (state: Pick<CamaleonState, 'players'>, seat: number | null): string =>
    state.players.find((player) => player.seat === seat)?.name ?? '';

/** How long the room holds its breath before a round shows what it hides. */
const SUSPENSE_MS = 1_800;

function useSuspense(onOver: () => void): boolean {
    const [over, setOver] = useState(false);
    const onOverRef = useRef(onOver);
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setOver(true);
            onOverRef.current();
        }, SUSPENSE_MS);
        return () => window.clearTimeout(timer);
    }, []);
    return over;
}

export function Heading({
    eyebrow,
    title,
    children,
    aside,
}: {
    eyebrow: ReactNode;
    title: ReactNode;
    children?: ReactNode;
    /** Beside the eyebrow: the clock. */
    aside?: ReactNode;
}) {
    return (
        <div className="flex w-full shrink-0 flex-col items-center gap-1 text-center">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <Eyebrow className={ClassnameHelper.join(acc.text, 'tv:text-xl')}>
                    {eyebrow}
                </Eyebrow>
                {aside}
            </div>
            <h2 className="text-balance break-words text-2xl font-extrabold leading-tight text-white sm:text-3xl short:text-xl tv:text-5xl">
                {title}
            </h2>
            {children && (
                <p className="text-balance text-sm text-gray-300 tv:text-xl">{children}</p>
            )}
        </div>
    );
}

export const VoteClock = ({ state }: { state: CamaleonState }) =>
    state.voteEndsAt === null ? null : (
        <Countdown endsAt={state.voteEndsAt} totalMs={state.voteSeconds * 1_000} />
    );

/** Everyone in speaking order, with who has the floor. */
export function SpeakingOrder({ state, me }: { state: CamaleonState; me?: number }) {
    return (
        <PlayerChips
            aria-label="Orden para hablar"
            players={state.order.map((seat, index) => ({
                seat,
                name: nameOf(state, seat),
                status:
                    index < state.spoken ? 'ready' : index === state.spoken ? 'active' : 'waiting',
            }))}
            me={me}
            accentChip={acc.chip}
        />
    );
}

/** Who has answered already: the waiting has names, so the table does the hurrying. */
export function Answers({ state, me }: { state: CamaleonState; me?: number }) {
    return (
        <PlayerChips
            players={state.players.map(({ seat, name }) => ({
                seat,
                name,
                status: state.ready.includes(seat) ? 'ready' : 'waiting',
                note: state.words[seat] && `«${state.words[seat]}»`,
            }))}
            me={me}
            accentChip={acc.chip}
        />
    );
}

export function Score({ state, me }: { state: CamaleonState; me?: number }) {
    const gained = state.result?.gained ?? {};
    return (
        <PlayerChips
            aria-label={`Marcador, a ${state.target} puntos`}
            players={standings(state).map(({ seat, name, score }) => ({
                seat,
                name,
                status: gained[seat] ? 'ready' : undefined,
                note: gained[seat] ? `${score} (+${gained[seat]})` : String(score),
            }))}
            me={me}
            accentChip={acc.chip}
        />
    );
}

/** Who voted for whom. Half the fun is asking for explanations. */
function Votes({ state }: { state: CamaleonState }) {
    const voted = state.players
        .map(({ seat, name }) => ({
            seat,
            name,
            voters: state.players
                .filter((player) => state.votes[player.seat] === seat)
                .map((player) => player.name),
        }))
        .filter(({ voters }) => voters.length > 0)
        .sort((a, b) => b.voters.length - a.voters.length);
    if (voted.length === 0) return null;
    return (
        <p className="shrink-0 text-xs leading-relaxed text-gray-400 tv:text-lg">
            {voted.map(({ seat, name, voters }, index) => (
                <span key={seat}>
                    {index > 0 && ' · '}
                    <span className="font-semibold text-gray-200">A {name}</span>:{' '}
                    {listNames(voters)}
                </span>
            ))}
        </p>
    );
}

/** `guess`: the chameleon is caught and has one shot left. The whole room watches the finger. */
export function LastShot({
    state,
    size,
    me,
    children,
    onPick,
    picked = state.pointing,
}: {
    state: CamaleonState;
    size: 'phone' | 'room';
    me?: number;
    children?: ReactNode;
    onPick?: (cell: number) => void;
    /** This phone knows where its own finger is before the host does. */
    picked?: number | null;
}) {
    const isMe = me === state.chameleon;
    const shown = useSuspense(() => feedback(isMe ? 'fail' : 'reveal'));
    const name = nameOf(state, state.chameleon);
    if (!state.topic) return null;
    if (!shown) return <Accused name={name} />;
    return (
        <>
            <Heading
                eyebrow={isMe ? '¡Te han pillado! 🦎' : `¡${name} es el camaleón! 🦎`}
                title={isMe ? '¿Cuál era la palabra?' : 'Le queda una bala'}
            >
                {isMe
                    ? 'Si la aciertas, te llevas 1 punto y los demás, nada.'
                    : 'Está buscando la palabra secreta. Cara de póker.'}
            </Heading>
            <Board
                topic={state.topic}
                size={size}
                marks={picked === null ? {} : { [picked]: 'pointing' }}
                onPick={onPick}
            />
            {children}
            <Votes state={state} />
        </>
    );
}

const Accused = ({ name }: { name: string }) => (
    <div role="status" className="flex flex-col items-center gap-3 py-10">
        <Eyebrow className="tv:text-xl">Habéis señalado a…</Eyebrow>
        <p className="animate-pulse break-words text-4xl font-extrabold text-white tv:text-7xl">
            {name}
        </p>
    </div>
);

/** `result`: what happened, the secret word at last, and what everyone takes. */
export function Result({
    state,
    size,
    me,
}: {
    state: CamaleonState;
    size: 'phone' | 'room';
    me?: number;
}) {
    const { result, topic, cell } = state;
    const won = me === undefined ? result?.outcome === 'failed' : !!result?.gained[me];
    const shown = useSuspense(() => feedback(won ? 'success' : 'fail'));
    if (!result || !topic || cell === null) return null;

    const chameleon = nameOf(state, state.chameleon);
    const accused = accusedOf(state.votes);
    const named = result.guess === null ? null : topic.words[result.guess];
    const secret = topic.words[cell];

    if (!shown && result.outcome === 'escaped') {
        if (accused !== null) return <Accused name={nameOf(state, accused)} />;
        return (
            <Heading eyebrow="La votación" title="No señaláis a nadie">
                {Object.keys(state.votes).length === 0 ? 'Ni un voto.' : 'Hay empate arriba.'} El
                camaleón se frota las patas…
            </Heading>
        );
    }

    const marks: Partial<Record<number, CellMark>> = {};
    if (result.guess !== null) marks[result.guess] = shown ? 'miss' : 'pointing';
    if (shown) marks[cell] = 'hit';

    return (
        <>
            {!shown ? (
                <Heading
                    eyebrow={`${chameleon} dice…`}
                    title={named ? `«${named}»` : 'Pues no dice nada'}
                />
            ) : result.outcome === 'escaped' ? (
                <Heading eyebrow="¡Se ha librado! 🦎" title={`El camaleón era ${chameleon}`}>
                    {accused === null
                        ? 'Para pillarlo hay que votarlo más que a nadie.'
                        : `${nameOf(state, accused)} no tenía la culpa de nada.`}
                </Heading>
            ) : result.outcome === 'guessed' ? (
                <Heading eyebrow="Pillado, pero listo 🦎" title={`¡${chameleon} lo ha clavado!`}>
                    Alguien fue demasiado claro con su palabra.
                </Heading>
            ) : (
                <Heading eyebrow="¡Camaleón cazado! 🎯" title={`La palabra era «${secret}»`}>
                    {named ? `${chameleon} creía que era «${named}».` : `${chameleon} no contestó.`}
                </Heading>
            )}
            <Board topic={topic} size={size} marks={marks} />
            {shown && (
                <>
                    {result.outcome === 'escaped' && <Votes state={state} />}
                    <Score state={state} me={me} />
                </>
            )}
        </>
    );
}
