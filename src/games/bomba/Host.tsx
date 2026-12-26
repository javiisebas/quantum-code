'use client';

import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Podium } from '@/platform/ui/Podium';
import { motion } from 'framer-motion';
import { HostActions } from '../_shared/live/HostActions';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { listNames } from '../_shared/text';
import { bombaContent } from './content';
import {
    BombaState,
    inPlay,
    nameOf,
    nextSeat,
    standings,
    tempoOf,
    vetoesNeeded,
    winnersOf,
} from './domain';
import { HostControls } from './HostControls';
import { acc, loserLine, resultOf } from './look';
import { BOMBA_ID, bombaManifest } from './manifest';
import { Bomb, Boom, Crew, PromptBlock, Ready } from './parts';
import { BombaPhoneView } from './Player';
import { BombaEngine, useBombaEngine } from './use-bomba-engine';
import { useTicking } from './use-ticking';

/** La Bomba host: gather players in the lobby, then run the game behind whichever view fits. */
export function BombaHost() {
    return (
        <LiveLobby game={BOMBA_ID} content={bombaContent} hostCanPlay>
            {(session) => <BombaGame session={session} />}
        </LiveLobby>
    );
}

function BombaGame({ session }: { session: LiveSession<string> }) {
    const { code, hostSeat } = session;
    const engine = useBombaEngine(session);

    // The host is one of the players: this device is their phone, plus the host's buttons.
    if (hostSeat && engine.state.players.some((player) => player.seat === hostSeat.seat)) {
        return (
            <LiveManifestProvider manifest={bombaManifest}>
                <BombaPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={engine.state}
                    controls={<HostControls engine={engine} me={hostSeat.seat} />}
                />
            </LiveManifestProvider>
        );
    }
    return <Board engine={engine} />;
}

function Board({ engine }: { engine: BombaEngine }) {
    const { state } = engine;
    const { phase, nonce, pass } = state;
    useTicking(phase === 'playing', state.heldSince, tempoOf(nonce, pass));
    useCue('boom', phase === 'boom', nonce);

    return (
        <LiveBoard
            manifest={bombaManifest}
            accentChip={acc.chip}
            round={phase === 'final' ? null : state.round}
            totalRounds={state.rules.rounds}
        >
            {phase === 'final' ? (
                <Final state={state} onRestart={engine.restart} onLobby={engine.toLobby} />
            ) : (
                <div className="flex w-full flex-col items-center gap-6 text-center short:gap-3 tv:gap-8">
                    {phase === 'ready' && (
                        <>
                            <Ready state={state} />
                            <Crew state={state} />
                        </>
                    )}
                    {phase === 'playing' && <Playing state={state} />}
                    {phase === 'boom' && <Boom state={state} />}
                    <HostControls engine={engine} />
                </div>
            )}
        </LiveBoard>
    );
}

function Playing({ state }: { state: BombaState }) {
    const duel = state.rules.lives !== null && inPlay(state).length === 2;
    const needed = vetoesNeeded(state, state.passedBy);
    return (
        <>
            {state.prompt && <PromptBlock prompt={state.prompt} />}
            <div className="flex w-full flex-col items-center gap-3 short:gap-1">
                <Bomb state={state} className="text-7xl short:text-5xl tv:text-9xl" />
                <Eyebrow className={`${acc.text} tv:text-lg`}>
                    {duel ? 'Duelo final. La tiene' : 'La tiene'}
                </Eyebrow>
                <motion.p
                    key={state.pass}
                    initial={{ opacity: 0, x: 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className="max-w-full text-balance break-words text-5xl font-extrabold leading-tight text-white short:text-4xl tv:text-8xl"
                >
                    {nameOf(state, state.holder)}
                </motion.p>
                <p role="status" className="text-base text-gray-300 tv:text-2xl">
                    {state.refused
                        ? '¡No ha colado! Tiene que decir otra cosa.'
                        : state.vetoes > 0 && needed !== null
                          ? `No vale: ${state.vetoes} de ${needed}`
                          : `Después, ${nameOf(state, nextSeat(state, state.holder))}`}
                </p>
            </div>
            <Crew state={state} />
        </>
    );
}

function Final({
    state,
    onRestart,
    onLobby,
}: {
    state: BombaState;
    onRestart: () => void;
    onLobby: () => void;
}) {
    const board = standings(state);
    const winners = winnersOf(board);
    useCue('success', true, 'final');
    return (
        <>
            <Podium
                accent={acc}
                label={
                    state.rules.lives !== null
                        ? 'Queda en pie'
                        : winners.length > 1
                          ? 'Empate de artificieros'
                          : 'Manos de artificiero'
                }
                title={listNames(winners.map(({ name }) => name)) || 'Nadie'}
                entries={board.map((line) => ({
                    id: line.seat,
                    name: line.name,
                    score: resultOf(state, line),
                }))}
                onRestart={onRestart}
            />
            <p className="shrink-0 text-balance pt-2 text-center text-base text-gray-300 tv:text-2xl">
                {loserLine(board, state.nonce)}
            </p>
            <div className="shrink-0 pt-2">
                <HostActions
                    secondary={[{ label: 'Cambiar jugadores u opciones', onPress: onLobby }]}
                />
            </div>
        </>
    );
}
