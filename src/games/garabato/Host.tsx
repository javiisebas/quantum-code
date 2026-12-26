'use client';

import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Podium } from '@/platform/ui/Podium';
import { Segmented } from '@/platform/ui/Segmented';
import { useMemo, useState } from 'react';
import { HostActions } from '../_shared/live/HostActions';
import { LiveBoard } from '../_shared/live/LiveBoard';
import { LiveLobby } from '../_shared/live/LiveLobby';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { listNames, pointsLabel } from '../_shared/text';
import { garabatoContent } from './content';
import { GarabatoState, leadersOf, standings } from './domain';
import { Gallery } from './Gallery';
import { HostControls } from './HostControls';
import { acc } from './look';
import { GARABATO_ID, garabatoManifest } from './manifest';
import { Clock, FavouriteTitle, nameOf, Reveal, ShownSketch, SketchLabel, Waiting } from './parts';
import { BlankRound, GarabatoPhoneView } from './Player';
import { useGarabatoEngine } from './use-garabato-engine';

/** Garabato host: gather players in the lobby, then run the game behind whichever view fits. */
export function GarabatoHost() {
    return (
        <LiveLobby game={GARABATO_ID} content={garabatoContent} hostCanPlay>
            {(session) => <GarabatoGame session={session} />}
        </LiveLobby>
    );
}

function GarabatoGame({ session }: { session: LiveSession<string> }) {
    const { code, hostSeat } = session;
    const engine = useGarabatoEngine(session);
    const { state, sketches } = engine;
    const album = useMemo(
        () => Object.fromEntries(sketches.map(({ id, strokes }) => [id, strokes])),
        [sketches],
    );

    const hostPlays = state.players.some((player) => player.seat === hostSeat?.seat);
    if (hostSeat && hostPlays) {
        return (
            <LiveManifestProvider manifest={garabatoManifest}>
                <GarabatoPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={engine.secrets[hostSeat.seat] ?? null}
                    album={album}
                    controls={<HostControls engine={engine} />}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={garabatoManifest}
            accentChip={acc.chip}
            round={state.phase === 'final' ? null : state.round}
            totalRounds={state.totalRounds}
        >
            {state.phase === 'final' ? (
                <Final
                    state={state}
                    album={album}
                    onRestart={engine.restart}
                    onLobby={engine.toLobby}
                />
            ) : (
                <>
                    <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-5 overflow-y-auto text-center [justify-content:safe_center] short:gap-3">
                        <Stage state={state} />
                    </div>
                    <div className="w-full shrink-0 pt-3">
                        <HostControls engine={engine} />
                    </div>
                </>
            )}
        </LiveBoard>
    );
}

function Stage({ state }: { state: GarabatoState }) {
    // The room looks up when there is a new drawing to look at.
    useCue('turn', state.phase === 'title', state.nonce);
    switch (state.phase) {
        case 'draw':
            return (
                <>
                    <Eyebrow className={acc.text}>Lápices en mano</Eyebrow>
                    <p className="text-balance text-3xl font-extrabold text-white short:text-2xl tv:text-6xl">
                        Dibuja la frase de tu móvil
                    </p>
                    <Clock state={state} size="lg" />
                    <p className="max-w-md text-sm text-gray-400 tv:max-w-2xl tv:text-xl">
                        Sin letras, sin números y sin mirar al de al lado. Lo que haya al acabar el
                        tiempo se manda solo.
                    </p>
                    <Waiting state={state} />
                </>
            );
        case 'title':
            return (
                <>
                    <SketchLabel state={state} />
                    <ShownSketch state={state} className="w-[min(100%,50dvh)]" />
                    <p className="text-balance text-lg font-bold text-white tv:text-3xl">
                        {state.sketch && nameOf(state, state.sketch.artist)} calla. Los demás,
                        inventaos un título que cuele.
                    </p>
                    <Waiting state={state} />
                </>
            );
        case 'vote':
            return (
                <>
                    <SketchLabel state={state} />
                    <div className="flex w-full flex-col items-center gap-4 tv:grid tv:grid-cols-2 tv:gap-8">
                        <ShownSketch
                            state={state}
                            className="w-[min(100%,30dvh)] tv:w-[min(100%,56dvh)] tv:justify-self-center"
                        />
                        <div className="flex w-full flex-col gap-2">
                            <p className="text-lg font-bold text-white tv:text-3xl">
                                ¿Cuál es el título de verdad?
                            </p>
                            <ul className="flex flex-col gap-2">
                                {state.choices.map(({ id, text }) => (
                                    <li
                                        key={id}
                                        className="break-words rounded-xl bg-white/5 px-4 py-2 text-left font-semibold text-white ring-1 ring-inset ring-white/10 tv:text-2xl"
                                    >
                                        {text}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                    <Waiting state={state} />
                </>
            );
        case 'reveal':
            return (
                <>
                    <SketchLabel state={state} />
                    <Reveal key={state.nonce} state={state} />
                </>
            );
        case 'blank':
            return <BlankRound />;
        default:
            return null;
    }
}

type Tab = 'podium' | 'gallery';

const TABS = [
    { value: 'podium', label: 'Podio' },
    { value: 'gallery', label: 'Galería' },
] as const;

function Final({
    state,
    album,
    onRestart,
    onLobby,
}: {
    state: GarabatoState;
    album: Readonly<Record<string, string>>;
    onRestart: () => void;
    onLobby: () => void;
}) {
    const [tab, setTab] = useState<Tab>('podium');
    const board = standings(state);
    const top = leadersOf(board);
    useCue('success', top.length > 0, state.nonce);
    return (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-3 text-center">
            <div className="w-full max-w-xs shrink-0">
                <Segmented
                    options={TABS}
                    value={tab}
                    onChange={setTab}
                    accentClass={acc.solidButton}
                    aria-label="Qué ver"
                />
            </div>
            {tab === 'gallery' ? (
                <Gallery state={state} album={album} />
            ) : (
                <>
                    <Podium
                        accent={acc}
                        label={top.length > 1 ? 'Genios a pachas' : 'Genio incomprendido'}
                        title={
                            top.length === 0
                                ? 'Nadie ha puntuado'
                                : listNames(top.map((line) => line.name))
                        }
                        caption={top[0] && pointsLabel(top[0].score)}
                        entries={board.map((line) => ({ ...line, unit: 'pts' }))}
                        onRestart={onRestart}
                    />
                    {state.favourite && (
                        <FavouriteTitle state={state} favourite={state.favourite} />
                    )}
                </>
            )}
            <HostActions
                secondary={[{ label: 'Cambiar jugadores u opciones', onPress: onLobby }]}
            />
        </div>
    );
}
