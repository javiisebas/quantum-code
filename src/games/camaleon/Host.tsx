'use client';

import { Podium } from '@/platform/ui/Podium';
import { Surface } from '@/platform/ui/Surface';
import { HostActions } from '../_shared/live/HostActions';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { pointsLabel } from '../_shared/text';
import { Board } from './Board';
import { camaleonContent } from './content';
import { type CamaleonState, speakingSeat, standings } from './domain';
import { HostControls } from './HostControls';
import { acc } from './look';
import { CAMALEON_ID, camaleonManifest } from './manifest';
import { Answers, Heading, LastShot, nameOf, Result, SpeakingOrder, VoteClock } from './parts';
import { CamaleonPhoneView } from './Player';
import type { Topic } from './topic';
import { useCamaleonEngine } from './use-camaleon-engine';

/** El Camaleón host: gather players in the lobby, then run the game behind whichever view fits. */
export function CamaleonHost() {
    return (
        <LiveLobby game={CAMALEON_ID} content={camaleonContent} hostCanPlay>
            {(session) => <CamaleonGame session={session} />}
        </LiveLobby>
    );
}

function CamaleonGame({ session }: { session: LiveSession<Topic> }) {
    const { code, hostSeat } = session;
    const engine = useCamaleonEngine(session);
    const { state } = engine;

    // The host is one of the players: this device is their phone, plus the host's buttons.
    if (hostSeat && state.players.some((player) => player.seat === hostSeat.seat)) {
        return (
            <LiveManifestProvider manifest={camaleonManifest}>
                <CamaleonPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={engine.secrets?.[hostSeat.seat] ?? null}
                    controls={<HostControls engine={engine} me={hostSeat.seat} />}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={camaleonManifest}
            accentChip={acc.chip}
            round={state.phase === 'final' ? null : state.hand}
            totalRounds={null}
        >
            {state.phase === 'final' ? (
                <Final state={state} onRestart={engine.restart} onLobby={engine.toLobby} />
            ) : (
                <div className="flex w-full flex-col items-center gap-5 text-center short:gap-3">
                    <Stage state={state} />
                    <HostControls engine={engine} />
                </div>
            )}
        </LiveBoard>
    );
}

function Stage({ state }: { state: CamaleonState }) {
    // The room looks up when the talking is over and it is time to point at someone.
    useCue('turn', state.phase === 'vote', state.nonce);
    const { phase, topic, nonce } = state;

    if (phase === 'pick') {
        return (
            <>
                <Heading
                    eyebrow={`Ronda ${state.hand}`}
                    title={`${nameOf(state, state.picker)} elige el tema`}
                >
                    En su móvil. Se admiten sobornos.
                </Heading>
                <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                    {state.offers.map(({ theme, sample }) => (
                        <Surface key={theme} className="flex flex-col gap-1 p-5 tv:p-10">
                            <p className="text-xl font-extrabold text-white tv:text-4xl">{theme}</p>
                            <p className="text-sm text-gray-400 tv:text-xl">{sample}…</p>
                        </Surface>
                    ))}
                </div>
            </>
        );
    }
    if (phase === 'guess') return <LastShot key={nonce} state={state} size="room" />;
    if (phase === 'result') return <Result key={nonce} state={state} size="room" />;
    if (!topic) return null;

    const typed = state.clueMode === 'typed';
    return (
        <>
            {phase === 'vote' ? (
                <Heading
                    eyebrow={topic.theme}
                    title="¿Quién es el camaleón?"
                    aside={<VoteClock state={state} />}
                >
                    Debatid y votad en el móvil. Si hay empate, se libra.
                </Heading>
            ) : (
                <Heading
                    eyebrow={topic.theme}
                    title={
                        typed
                            ? 'Escribid una palabra'
                            : `Habla ${nameOf(state, speakingSeat(state))}`
                    }
                >
                    {typed
                        ? 'Que tenga que ver con la secreta. Saldrán todas a la vez.'
                        : 'Una sola palabra que tenga que ver con la secreta.'}
                </Heading>
            )}
            <Board topic={topic} size="room" />
            {phase === 'clues' && !typed ? (
                <SpeakingOrder state={state} />
            ) : (
                <Answers state={state} />
            )}
        </>
    );
}

function Final({
    state,
    onRestart,
    onLobby,
}: {
    state: CamaleonState;
    onRestart: () => void;
    onLobby: () => void;
}) {
    const board = standings(state);
    const winners = board.filter((line) => line.rank === 1);
    useCue('success', true, 'final');
    return (
        <>
            <Podium
                accent={acc}
                label={winners.length > 1 ? 'Empate de lenguas largas' : 'A este no se la cuelan'}
                caption={winners[0] && pointsLabel(winners[0].score)}
                entries={board.map(({ seat, name, score }) => ({
                    id: seat,
                    name,
                    score,
                    unit: 'pts',
                }))}
                onRestart={onRestart}
            />
            <div className="shrink-0 pt-2">
                <HostActions
                    secondary={[{ label: 'Cambiar jugadores u opciones', onPress: onLobby }]}
                />
            </div>
        </>
    );
}
