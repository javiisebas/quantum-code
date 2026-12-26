'use client';

import { Podium, ScoreChips } from '@/platform/ui/Podium';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { HostActions } from '../_shared/live/HostActions';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { listNames, pointsLabel } from '../_shared/text';
import { FloatingCheers } from './Cheers';
import { chispasContent } from './content';
import { ChispasState, leaders, standings } from './domain';
import { HostControls } from './HostControls';
import { acc } from './look';
import { CHISPAS_ID, chispasManifest } from './manifest';
import { BestAnswerLine, PhaseLine, Progress, RevealStage, useReveal } from './parts';
import { ChispasPhoneView } from './Player';
import { useChispasEngine } from './use-chispas-engine';

/** Chispas host: gather players in the lobby, then run the game behind whichever view fits. */
export function ChispasHost() {
    return (
        <LiveLobby game={CHISPAS_ID} content={chispasContent} hostCanPlay>
            {(session) => <ChispasGame session={session} />}
        </LiveLobby>
    );
}

function ChispasGame({ session }: { session: LiveSession<string> }) {
    const { code, hostSeat } = session;
    const engine = useChispasEngine(session);
    const { state } = engine;

    // The host is one of the players: this device is their phone, plus the buttons that move the
    // game along.
    if (hostSeat && state.players.some((player) => player.seat === hostSeat.seat)) {
        return (
            <LiveManifestProvider manifest={chispasManifest}>
                <ChispasPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={engine.secrets[hostSeat.seat] ?? null}
                    cheers={engine.cheers}
                    controls={<HostControls engine={engine} />}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={chispasManifest}
            accentChip={acc.chip}
            round={state.phase === 'final' ? null : state.round}
            totalRounds={state.totalRounds}
        >
            {state.phase === 'final' ? (
                <Final state={state} onRestart={engine.restart} onLobby={engine.toLobby} />
            ) : (
                <div className="flex w-full flex-col items-center gap-6 text-center tv:gap-10 short:gap-3">
                    <Stage state={state} />
                    <HostControls engine={engine} />
                </div>
            )}
            <FloatingCheers cheers={engine.cheers} />
        </LiveBoard>
    );
}

function Stage({ state }: { state: ChispasState }) {
    const { done } = useReveal(state);
    // The room looks up when there is a new prompt and when there is something to read.
    useCue('turn', state.phase === 'write' || state.phase === 'vote', state.nonce);

    if (state.phase === 'reveal') {
        return (
            <>
                <RevealStage key={state.nonce} state={state} />
                {done && (
                    <ScoreChips
                        entries={standings(state).map(({ seat, name, score }) => ({
                            id: seat,
                            name,
                            score,
                        }))}
                        accentChip={acc.chip}
                    />
                )}
            </>
        );
    }

    if (state.phase === 'write') {
        return (
            <>
                <PhaseLine state={state}>Escribid en el móvil</PhaseLine>
                <h2 className="text-balance break-words text-3xl font-extrabold text-white sm:text-5xl tv:text-7xl short:text-2xl">
                    {state.prompt}
                </h2>
                <Progress state={state} />
            </>
        );
    }

    const many = state.options.length > 4;
    return (
        <>
            <PhaseLine state={state}>Votad en el móvil</PhaseLine>
            <h2 className="text-balance break-words text-xl font-bold text-gray-200 tv:text-4xl">
                {state.prompt}
            </h2>
            <ul
                className={ClassnameHelper.join(
                    'grid w-full gap-3 tv:gap-4',
                    many && 'sm:grid-cols-2',
                )}
            >
                {state.options.map(({ id, text }) => (
                    <li key={id}>
                        <Surface
                            radius="2xl"
                            className={ClassnameHelper.join(
                                'flex h-full items-center justify-center break-words px-4 py-3 text-lg font-bold text-white',
                                many ? 'tv:text-2xl' : 'sm:text-2xl tv:py-5 tv:text-4xl',
                            )}
                        >
                            {text}
                        </Surface>
                    </li>
                ))}
            </ul>
            <Progress state={state} />
        </>
    );
}

function Final({
    state,
    onRestart,
    onLobby,
}: {
    state: ChispasState;
    onRestart: () => void;
    onLobby: () => void;
}) {
    const board = standings(state);
    const top = leaders(board);
    useCue('success', top.length > 0, 'final');
    return (
        <>
            <Podium
                accent={acc}
                label={
                    top.length === 0
                        ? 'Hoy no era el día'
                        : top.length > 1
                          ? 'Empate de ingenio'
                          : 'Con más chispa que nadie'
                }
                title={
                    top.length === 0 ? 'Nadie ha puntuado' : listNames(top.map((line) => line.name))
                }
                caption={top[0] && pointsLabel(top[0].score)}
                entries={board.map(({ seat, name, score }) => ({
                    id: seat,
                    name,
                    score,
                    unit: 'pts',
                }))}
                onRestart={onRestart}
            />
            <div className="flex w-full shrink-0 flex-col items-center gap-3 pt-3">
                <BestAnswerLine state={state} />
                <HostActions
                    secondary={[{ label: 'Cambiar jugadores u opciones', onPress: onLobby }]}
                />
            </div>
        </>
    );
}
