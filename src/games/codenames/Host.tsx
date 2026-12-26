'use client';

import { feedback, SoundToggle } from '@/platform/feedback';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { ConfirmModal } from '@/platform/ui/ConfirmModal';
import { ConnectionBadge } from '@/platform/ui/ConnectionBadge';
import { Countdown } from '@/platform/ui/Countdown';
import { HowToPlayButton } from '@/platform/ui/HowToPlay';
import { useModal } from '@/platform/ui/modal-context';
import { Screen, ScreenBody } from '@/platform/ui/Screen';
import { TopBar } from '@/platform/ui/TopBar';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { HostActions } from '../_shared/live/HostActions';
import { BackToLobbyAction } from '../_shared/live/host-session';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { useCue } from '../_shared/live/use-cue';
import { useTimeUp } from '../_shared/live/use-time-up';
import { BoardCard } from './cards';
import { codenamesContent } from './content';
import { CodenamesState, Team, UndoKind } from './domain';
import { endingLine, guessesLabel, lastLine, nameOf, TEAM_LOOK } from './look';
import { CODENAMES_ID, codenamesManifest } from './manifest';
import { Setup } from './Setup';
import { CodenamesEngine, useCodenamesEngine } from './use-codenames-engine';

/** Código Secreto host: the lobby, and then this device is the board. */
export function CodenamesHost() {
    return (
        <LiveLobby game={CODENAMES_ID} content={codenamesContent}>
            {(session) => <CodenamesBoard session={session} />}
        </LiveLobby>
    );
}

function CodenamesBoard({ session }: { session: LiveSession<string> }) {
    const engine = useCodenamesEngine(session);
    const { state } = engine;
    return (
        // Wider than any other screen: 25 words that people read from the sofa want every pixel.
        <Screen className="tv:max-w-[100rem]">
            <TopBar
                emoji={codenamesManifest.emoji}
                title={codenamesManifest.name}
                right={
                    <>
                        <ConnectionBadge />
                        <HowToPlayButton manifest={codenamesManifest} />
                        <SoundToggle />
                        <BackToLobbyAction />
                    </>
                }
            />
            <ScreenBody width="stage" className="max-w-none gap-3 short:gap-2 short:py-1">
                {state.phase === 'setup' ? (
                    <Setup
                        players={state.players}
                        previous={{ teams: state.teams, spies: state.spies }}
                        onStart={engine.start}
                    />
                ) : (
                    <Match engine={engine} />
                )}
            </ScreenBody>
        </Screen>
    );
}

function Match({ engine }: { engine: CodenamesEngine }) {
    const { state } = engine;
    const { last, nonce, active } = state;
    // A tap only chooses the card: a TV remote or a sleeve must not end a match.
    const [choice, setChoice] = useState<{ nonce: string; index: number } | null>(null);
    const chosen = choice?.nonce === nonce ? choice.index : null;

    const cue = last ? `${state.match}-${last.step}` : '';
    useCue('success', last !== null && last.color === last.team, cue);
    useCue('fail', last !== null && last.color !== last.team && last.color !== 'assassin', cue);
    useCue('boom', last?.color === 'assassin', cue);
    useCue('turn', state.phase === 'guess', `${state.match}-${state.clues.length}`);

    return (
        <>
            {state.phase === 'final' && state.winner && (
                <ConfettiBurst colors={TEAM_LOOK[state.winner].confetti} />
            )}
            <div className="grid w-full shrink-0 grid-cols-[minmax(4.5rem,1fr)_minmax(0,3fr)_minmax(4.5rem,1fr)] items-stretch gap-2 sm:gap-4">
                <TeamPanel state={state} team="red" />
                <Headline state={state} />
                <TeamPanel state={state} team="blue" />
            </div>

            <div
                key={state.match}
                role="group"
                aria-label="Tablero"
                className="grid w-full flex-1 auto-rows-[minmax(3rem,1fr)] grid-cols-3 gap-1.5 sm:grid-cols-5 sm:gap-2 tv:gap-3"
            >
                {state.words.map((word, index) => {
                    const color = state.colors[index] ?? null;
                    const playable = state.phase === 'guess' && !color;
                    return (
                        <motion.div
                            key={index}
                            className="min-w-0"
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.3, delay: index * 0.03 }}
                        >
                            <BoardCard
                                word={word}
                                color={color}
                                ghost={state.settled && !state.revealed[index]}
                                isLast={last?.index === index}
                                isSelected={chosen === index}
                                pointers={state.players
                                    .filter(({ seat }) => state.points[seat] === index)
                                    .map(({ name }) => name)}
                                team={active}
                                onPress={
                                    playable
                                        ? () => {
                                              feedback('tap');
                                              setChoice(chosen === index ? null : { nonce, index });
                                          }
                                        : undefined
                                }
                            />
                        </motion.div>
                    );
                })}
            </div>

            <div className="flex min-h-24 w-full shrink-0 flex-col items-center justify-center short:min-h-[5.5rem]">
                <Controls engine={engine} chosen={chosen} onCancel={() => setChoice(null)} />
            </div>
        </>
    );
}

function TeamPanel({ state, team }: { state: CodenamesState; team: Team }) {
    const look = TEAM_LOOK[team];
    const isOn = state.phase === 'final' ? state.winner === team : state.active === team;
    return (
        <div
            className={ClassnameHelper.join(
                'flex min-w-0 flex-col items-center justify-center rounded-2xl px-2 py-2 text-center ring-1 ring-inset transition-colors',
                isOn ? `${look.highlight} ring-2` : 'bg-white/5 ring-white/10',
            )}
        >
            <p
                className={ClassnameHelper.join(
                    'text-sm font-bold capitalize tv:text-xl',
                    look.text,
                )}
            >
                {look.name}
            </p>
            <p className="text-4xl font-extrabold tabular-nums text-white short:text-3xl tv:text-6xl">
                {state.remaining[team]}
                <span className="sr-only"> palabras por encontrar</span>
            </p>
            <p className="max-w-full truncate text-xs text-gray-300 tv:text-lg">
                🕵️ {nameOf(state, state.spies[team])}
            </p>
            {state.wins.red + state.wins.blue > 0 && (
                <p className="text-xs font-semibold text-amber-200 tv:text-lg">
                    🏆 {state.wins[team]}
                    <span className="sr-only"> partidas ganadas</span>
                </p>
            )}
        </div>
    );
}

/** The one thing the room has to know right now. Also the final verdict: it never covers a card. */
function Headline({ state }: { state: CodenamesState }) {
    const look = TEAM_LOOK[state.active];
    const { clue, winner } = state;
    const timeUp = useTimeUp(state.endsAt);
    const big =
        'max-w-full text-balance break-words text-2xl font-extrabold leading-tight text-white sm:text-4xl short:text-2xl tv:text-6xl';
    const small = 'text-balance text-xs text-gray-300 sm:text-sm tv:text-xl';

    if (state.phase === 'final' && winner) {
        return (
            <div
                role="status"
                className="flex min-w-0 flex-col items-center justify-center gap-1 text-center"
            >
                <p className={ClassnameHelper.join(big, TEAM_LOOK[winner].text)}>
                    Gana el equipo {TEAM_LOOK[winner].name}
                </p>
                <p className="text-balance text-sm font-medium text-white sm:text-base tv:text-2xl">
                    {endingLine(state)}
                </p>
                <p className={small}>
                    {state.settled ? 'Este era el mapa.' : 'El mapa completo, en unos segundos.'}
                </p>
            </div>
        );
    }

    // The clue being played is always the last one given.
    const before = (clue ? state.clues.slice(0, -1) : state.clues)
        .filter((entry) => entry.team === state.active && entry.text)
        .slice(-4)
        .map((entry) => `${entry.text} ${entry.number}`);
    return (
        <div className="flex min-w-0 flex-col items-center justify-center gap-1 text-center">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <p
                    className={ClassnameHelper.join(
                        'text-sm font-bold sm:text-base tv:text-2xl',
                        look.text,
                    )}
                >
                    Turno del equipo {look.name}
                </p>
                <Countdown
                    endsAt={state.endsAt}
                    totalMs={state.clockSeconds * 1_000}
                    onDone={() => feedback('tick')}
                />
            </div>
            <p role="status" className={ClassnameHelper.join(big, clue?.text && 'uppercase')}>
                {clue
                    ? `${clue.text || 'Pista en voz alta'} · ${clue.number}`
                    : `${nameOf(state, state.spies[state.active])} piensa la pista`}
            </p>
            <p role="status" className={small}>
                {[timeUp && '¡Tiempo!', lastLine(state), clue && guessesLabel(state.guessesLeft)]
                    .filter(Boolean)
                    .join(' ')}
            </p>
            {before.length > 0 && (
                <p className="max-w-full truncate text-xs text-gray-400 tv:text-lg">
                    Pistas de antes: {before.join(' · ')}
                </p>
            )}
        </div>
    );
}

const UNDO_LABEL: Record<UndoKind, string> = {
    clue: 'Deshacer la pista',
    card: 'Deshacer la última carta',
    pass: 'Deshacer el pase',
};

function Controls({
    engine,
    chosen,
    onCancel,
}: {
    engine: CodenamesEngine;
    chosen: number | null;
    onCancel: () => void;
}) {
    const { state, undoKind } = engine;
    const { openModal } = useModal();
    const undo = undoKind ? [{ label: UNDO_LABEL[undoKind], onPress: engine.undo }] : [];

    if (state.phase === 'final') {
        return state.settled ? (
            <HostActions
                primary={{
                    label: 'Otra partida',
                    onPress: engine.rematch,
                    accentClass: TEAM_LOOK[state.winner ?? 'red'].solidButton,
                }}
                secondary={[
                    { label: 'Cambiar equipos', onPress: engine.editTeams },
                    { label: 'Cambiar jugadores u opciones', onPress: engine.toLobby },
                ]}
            />
        ) : (
            <HostActions secondary={[...undo, { label: 'Ver el mapa', onPress: engine.settle }]} />
        );
    }

    if (state.phase === 'clue') {
        const spy = nameOf(state, state.spies[state.active]);
        return (
            <HostActions
                secondary={[
                    ...undo,
                    {
                        label: 'Cambiar de jefe',
                        onPress: () =>
                            openModal(
                                <ConfirmModal
                                    title={`¿Otro jefe en lugar de ${spy}?`}
                                    message="El siguiente de su equipo verá el mapa en su móvil y dará las pistas. Úsalo si alguien se ha ido."
                                    confirmLabel="Cambiar de jefe"
                                    onConfirm={engine.swapSpy}
                                />,
                            ),
                    },
                ]}
            />
        );
    }

    if (chosen !== null) {
        return (
            <HostActions
                primary={{
                    label: `Destapar «${state.words[chosen] ?? ''}»`,
                    onPress: () => engine.uncover(chosen),
                    accentClass: TEAM_LOOK[state.active].solidButton,
                }}
                secondary={[{ label: 'Mejor no', onPress: onCancel }]}
            />
        );
    }
    return (
        <>
            <p className="mb-2 text-center text-xs text-gray-400 tv:text-lg">
                Señalad en el móvil o tocad una carta aquí.
            </p>
            <HostActions secondary={[{ label: 'Pasar turno', onPress: engine.pass }, ...undo]} />
        </>
    );
}
