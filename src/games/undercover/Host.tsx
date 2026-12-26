'use client';

import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChip, PlayerChips } from '@/platform/ui/PlayerChips';
import { ReactNode } from 'react';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { undercoverContent } from './content';
import type { ImpostorState, WordPair } from './domain';
import { HostControls } from './HostControls';
import { acc, infiltratorsLabel } from './look';
import { UNDERCOVER_ID, undercoverManifest } from './manifest';
import { aliveOf, Ballot, candidateNames, Ending, nameOf, Reveal, Verdict } from './parts';
import { ImpostorPhoneView } from './Player';
import { useImpostorEngine } from './use-impostor-engine';

/** Impostor host: gather players in the lobby, then run the game behind whichever view fits. */
export function UndercoverHost() {
    return (
        <LiveLobby game={UNDERCOVER_ID} content={undercoverContent} hostCanPlay>
            {(session) => <ImpostorGame session={session} />}
        </LiveLobby>
    );
}

function ImpostorGame({ session }: { session: LiveSession<WordPair> }) {
    const { code, hostSeat } = session;
    const engine = useImpostorEngine(session);
    const { state } = engine;
    const controls = <HostControls engine={engine} />;

    // The host is one of the players: this device is their phone, plus the way to move things on.
    if (hostSeat && state.players.some((player) => player.seat === hostSeat.seat)) {
        return (
            <LiveManifestProvider manifest={undercoverManifest}>
                <ImpostorPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={engine.secrets[hostSeat.seat] ?? null}
                    controls={controls}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={undercoverManifest}
            accentChip={acc.chip}
            round={state.phase === 'end' ? null : state.round}
            totalRounds={null}
        >
            <div className="flex w-full flex-col items-center gap-5 text-center short:gap-3 tv:gap-8">
                <Stage state={state} />
                {controls}
            </div>
        </LiveBoard>
    );
}

function Stage({ state }: { state: ImpostorState }) {
    useCue('turn', state.phase === 'vote', state.nonce);
    useCue('success', state.phase === 'end', state.deal);
    switch (state.phase) {
        case 'deal':
            return (
                <Scene
                    eyebrow={state.hand > 1 ? `Palabra ${state.hand}` : 'Repartiendo'}
                    title="Mirad vuestra palabra"
                    text={`Cada uno en su móvil, y que nadie cotillee. ${infiltratorsLabel(state.infiltrators)}.`}
                >
                    <PlayerChips
                        players={state.players.map((player) => ({
                            ...player,
                            status: state.ready.includes(player.seat) ? 'ready' : 'waiting',
                        }))}
                        accentChip={acc.chip}
                    />
                </Scene>
            );
        case 'describe':
            return (
                <Scene
                    eyebrow="Turno de palabra"
                    title={`Habla ${nameOf(state, state.order[state.turn])}`}
                    text="Una sola palabra que describa la tuya, y «Ya está» en el móvil."
                >
                    <PlayerChips
                        players={speakers(state)}
                        accentChip={acc.chip}
                        aria-label="Orden para hablar"
                    />
                </Scene>
            );
        case 'vote':
            return (
                <Scene
                    eyebrow={state.runoff ? 'Empate: se vota otra vez' : 'A votar'}
                    title={state.runoff ? `¿${candidateNames(state)}?` : '¿A quién echáis?'}
                    text={
                        state.runoff
                            ? 'Si volvéis a empatar, no se va nadie.'
                            : 'Discutidlo en alto y votad en el móvil. Quedan ' +
                              `${aliveOf(state).length} en la mesa.`
                    }
                >
                    <Ballot state={state} />
                </Scene>
            );
        case 'reveal':
        case 'guess':
            return <Reveal key={state.nonce} state={state} />;
        case 'verdict':
            return <Verdict state={state} />;
        case 'end':
            return <Ending state={state} />;
    }
}

function Scene({
    eyebrow,
    title,
    text,
    children,
}: {
    eyebrow: string;
    title: string;
    text: string;
    children: ReactNode;
}) {
    return (
        <>
            <Eyebrow className={acc.text}>{eyebrow}</Eyebrow>
            <p className="max-w-full text-balance break-words text-4xl font-extrabold text-white short:text-3xl tv:text-7xl">
                {title}
            </p>
            <p className="max-w-md text-balance text-sm text-gray-300 tv:max-w-3xl tv:text-xl">
                {text}
            </p>
            {children}
        </>
    );
}

/** In speaking order; whoever is out goes last, struck through. */
const speakers = (state: ImpostorState): PlayerChip[] => [
    ...state.order.map((seat, index) => ({
        seat,
        name: nameOf(state, seat),
        status:
            index < state.turn
                ? ('ready' as const)
                : index === state.turn
                  ? ('active' as const)
                  : ('waiting' as const),
    })),
    ...state.out.map(({ seat }) => ({ seat, name: nameOf(state, seat), status: 'out' as const })),
];
