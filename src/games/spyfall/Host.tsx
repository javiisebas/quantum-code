'use client';

import { Podium } from '@/platform/ui/Podium';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { ReactNode } from 'react';
import { HostActions } from '../_shared/live/HostActions';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { listNames, pointsLabel } from '../_shared/text';
import { Place, spyfallContent } from './content';
import { leadersOf, SpyfallState, standings } from './domain';
import { HostControls } from './HostControls';
import { acc, nameOf } from './look';
import { SPYFALL_ID, spyfallManifest } from './manifest';
import { Answered, Clock, jurorSeats, juryRule, PlaceList, Reveal, TalkLine } from './parts';
import { SpyfallPhoneView } from './Player';
import { SpyfallEngine, useSpyfallEngine } from './use-spyfall-engine';

/** Spyfall host: gather players in the lobby, then run the game behind whichever view fits. */
export function SpyfallHost() {
    return (
        <LiveLobby game={SPYFALL_ID} content={spyfallContent} hostCanPlay>
            {(session) => <SpyfallGame session={session} />}
        </LiveLobby>
    );
}

function SpyfallGame({ session }: { session: LiveSession<Place> }) {
    const { code, hostSeat } = session;
    const engine = useSpyfallEngine(session);
    const { state } = engine;

    // The host is one of the players: this device is their phone, plus the buttons that move the
    // game along.
    if (hostSeat && state.players.some((player) => player.seat === hostSeat.seat)) {
        return (
            <LiveManifestProvider manifest={spyfallManifest}>
                <SpyfallPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={engine.secrets[hostSeat.seat] ?? null}
                    controls={<HostControls engine={engine} />}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={spyfallManifest}
            accentChip={acc.chip}
            round={state.phase === 'final' ? null : state.round}
            totalRounds={state.totalRounds}
        >
            {state.phase === 'final' ? (
                <Final engine={engine} />
            ) : (
                <div className="flex w-full flex-col items-center gap-6 text-center short:gap-3">
                    <Stage state={state} />
                    <HostControls engine={engine} />
                </div>
            )}
        </LiveBoard>
    );
}

const Headline = ({ children }: { children: ReactNode }) => (
    <p className="text-balance break-words text-3xl font-extrabold text-white short:text-2xl tv:text-6xl">
        {children}
    </p>
);

const Note = ({ children }: { children: ReactNode }) => (
    <p className="max-w-md text-balance text-sm text-gray-300 tv:max-w-3xl tv:text-2xl">
        {children}
    </p>
);

const BigEmoji = ({ children }: { children: string }) => (
    <span aria-hidden="true" className="text-7xl short:text-5xl tv:text-8xl">
        {children}
    </span>
);

function Stage({ state }: { state: SpyfallState }) {
    const { phase, accusation, guesser } = state;
    useCue(
        phase === 'vote' ? 'boom' : 'turn',
        phase !== 'cards' && phase !== 'reveal',
        state.nonce,
    );

    switch (phase) {
        case 'cards':
            return (
                <>
                    <BigEmoji>🕵️</BigEmoji>
                    <Headline>
                        {state.spyCount > 1
                            ? 'Hay dos espías entre vosotros'
                            : 'Hay un espía entre vosotros'}
                    </Headline>
                    <Note>
                        Mirad vuestra carta en el móvil, sin poner caras. Empezamos cuando la hayáis
                        visto todos.
                    </Note>
                    <Answered state={state} />
                </>
            );
        case 'talk':
            return (
                <>
                    <div className="flex w-full flex-col items-center justify-center gap-4 sm:flex-row sm:gap-8 short:gap-3">
                        <Clock state={state} size="lg" />
                        <div className="flex min-w-0 flex-col gap-2 sm:items-start sm:text-left">
                            <Headline>
                                <TalkLine state={state} />
                            </Headline>
                            <Note>Quien responde, pregunta. No vale devolvérsela al mismo.</Note>
                        </div>
                    </div>
                    <PlaceList places={state.pool} />
                    <PlayerChips
                        players={state.players.map((player) => ({
                            ...player,
                            note: state.spent.includes(player.seat) ? 'ya ha acusado' : undefined,
                        }))}
                        accentChip={acc.chip}
                    />
                </>
            );
        case 'accuse':
            return accusation ? (
                <>
                    <BigEmoji>🫵</BigEmoji>
                    <Headline>
                        {nameOf(state, accusation.accuser)} acusa a{' '}
                        <span className={acc.text}>{nameOf(state, accusation.accused)}</span>
                    </Headline>
                    <Note>
                        Escuchad la defensa y votad en el móvil. {juryRule(state)} Si condenáis a un
                        inocente, gana el espía.
                    </Note>
                    <Answered state={state} seats={jurorSeats(state, accusation)} />
                    <Clock state={state} />
                </>
            ) : null;
        case 'vote':
            return (
                <>
                    <BigEmoji>🗳️</BigEmoji>
                    <Headline>
                        {state.spyCount > 1 ? 'Señalad a un espía' : '¿Quién es el espía?'}
                    </Headline>
                    <Note>
                        Votad todos en el móvil. Si hay empate, se escapa: hablad antes de votar.
                    </Note>
                    <Answered state={state} />
                </>
            );
        case 'guess':
            return guesser === null ? null : (
                <>
                    <BigEmoji>🛑</BigEmoji>
                    <Headline>
                        <span className={acc.text}>{nameOf(state, guesser)}</span> es espía y ha
                        parado el reloj
                    </Headline>
                    <Note>Dice que sabe dónde estáis. Nadie abre la boca hasta que elija.</Note>
                    <PlaceList places={state.pool} />
                </>
            );
        case 'reveal':
            return <Reveal key={state.hand} state={state} />;
        case 'final':
            return null;
    }
}

function Final({ engine }: { engine: SpyfallEngine }) {
    const board = standings(engine.state);
    const top = leadersOf(board);
    useCue('success', top.length > 0, 'final');
    return (
        <>
            <Podium
                accent={acc}
                label={top.length > 1 ? 'Empate en la agencia' : 'Mejor agente'}
                title={top.length === 0 ? 'Nadie ha puntuado' : listNames(top.map((l) => l.name))}
                caption={top[0] && pointsLabel(top[0].score)}
                entries={board.map((line) => ({ ...line, unit: 'pts' }))}
                onRestart={engine.restart}
            />
            <div className="shrink-0 pt-2">
                <HostActions
                    secondary={[{ label: 'Cambiar jugadores u opciones', onPress: engine.toLobby }]}
                />
            </div>
        </>
    );
}
