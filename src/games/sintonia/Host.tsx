'use client';

import { Podium } from '@/platform/ui/Podium';
import { HostActions } from '../_shared/live/HostActions';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { listNames, pointsLabel } from '../_shared/text';
import { sintoniaContent, Spectrum } from './content';
import { Dial } from './Dial';
import { guessersOf, otherTeam, SintoniaState, standings, teamMembers } from './domain';
import { HostControls } from './HostControls';
import { acc, NEEDLE, TEAM_LOOK } from './look';
import { SINTONIA_ID, sintoniaManifest } from './manifest';
import { Answers, ClueLine, leaders, Reveal, Score, TurnLabel } from './parts';
import { SintoniaPhoneView } from './Player';
import { Setup } from './Setup';
import { useSintoniaEngine } from './use-sintonia-engine';

/** Sintonía host: gather players in the lobby, then run the game behind whichever view fits. */
export function SintoniaHost() {
    return (
        <LiveLobby game={SINTONIA_ID} content={sintoniaContent} hostCanPlay>
            {(session) => <SintoniaGame session={session} />}
        </LiveLobby>
    );
}

function SintoniaGame({ session }: { session: LiveSession<Spectrum> }) {
    const { code, hostSeat } = session;
    const engine = useSintoniaEngine(session);
    const { state } = engine;

    // The host is one of the players: from here on this device is their phone, plus the one
    // button that moves the game along. Choosing how to play is still the host's job.
    const hostPlays = state.players.some((player) => player.seat === hostSeat?.seat);
    if (hostSeat && hostPlays && state.phase !== 'setup') {
        return (
            <LiveManifestProvider manifest={sintoniaManifest}>
                <SintoniaPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={state.psychic.seat === hostSeat.seat ? engine.secret : null}
                    controls={<HostControls engine={engine} />}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={sintoniaManifest}
            accentChip={acc.chip}
            round={state.phase === 'setup' || state.phase === 'final' ? null : state.round}
            totalRounds={state.totalRounds}
        >
            {state.phase === 'setup' ? (
                <Setup
                    players={state.players}
                    rules={engine.rules}
                    previousTeams={state.teams}
                    onStart={engine.start}
                />
            ) : state.phase === 'final' ? (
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

function Stage({ state }: { state: SintoniaState }) {
    // The room looks up twice a turn: when there is a clue to aim at, and at the reveal.
    useCue('turn', state.phase === 'guess', state.nonce);
    if (state.phase === 'reveal') return <Reveal key={state.nonce} state={state} />;

    if (state.phase === 'clue') {
        return (
            <>
                <TurnLabel state={state} />
                <span aria-hidden="true" className="text-7xl short:text-5xl">
                    🔮
                </span>
                <p className="text-balance text-3xl font-extrabold text-white short:text-2xl tv:text-6xl">
                    {state.psychic.name} está pensando la pista
                </p>
                <p className="max-w-md text-sm text-gray-400 tv:max-w-2xl tv:text-xl">
                    Está eligiendo carta y viendo el blanco en su móvil. Ahora toca callar.
                </p>
                <Score state={state} />
            </>
        );
    }

    const rivals = otherTeam(state.activeTeam);
    const waitingFor = state.phase === 'bet' ? teamMembers(state, rivals) : guessersOf(state);
    return (
        <>
            <TurnLabel state={state} />
            <ClueLine state={state} />
            {state.spectrum && (
                <Dial
                    spectrum={state.spectrum}
                    needles={
                        state.teamDial === null
                            ? []
                            : [{ id: 'team', value: state.teamDial, color: NEEDLE }]
                    }
                />
            )}
            <p className="text-balance text-sm text-gray-300 tv:text-xl">
                {state.phase === 'bet' ? (
                    <>
                        <span className={TEAM_LOOK[rivals].text}>{TEAM_LOOK[rivals].name}</span>:
                        ¿el blanco está a la izquierda o a la derecha de la aguja?
                    </>
                ) : state.mode === 'teams' ? (
                    'Debatid y que cada uno mueva su aguja. Cuenta la del medio.'
                ) : (
                    'Cada uno apunta en su móvil. Sin pistas a los demás.'
                )}
            </p>
            <Answers players={waitingFor} ready={state.ready} />
        </>
    );
}

function Final({
    state,
    onRestart,
    onLobby,
}: {
    state: SintoniaState;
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
                        ? 'Cada uno en su onda'
                        : top.length > 1
                          ? 'Empate en la misma onda'
                          : 'En la misma onda'
                }
                title={top.length === 0 ? 'Nadie ha puntuado' : listNames(top.map((l) => l.name))}
                caption={top[0] && pointsLabel(top[0].score)}
                entries={board.map((line) => ({ ...line, unit: 'pts' }))}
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
