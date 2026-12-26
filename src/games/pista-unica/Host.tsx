'use client';

import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { LiveBoard } from '../_shared/live/LiveBoard';
import { LiveLobby } from '../_shared/live/LiveLobby';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { pistaUnicaContent } from './content';
import { COMPARE_SECONDS, hitsOf, type PistaState } from './domain';
import { HostControls } from './HostControls';
import { acc, cancelledLabel, nameOf } from './look';
import { PISTA_UNICA_ID, pistaUnicaManifest } from './manifest';
import { ClueCards, Final, LastCard, Progress, Result, Track } from './parts';
import { PistaPhoneView } from './Player';
import { usePistaEngine } from './use-pista-engine';

/** Pista única host: gather players in the lobby, then run the game behind whichever view fits. */
export function PistaUnicaHost() {
    return (
        <LiveLobby game={PISTA_UNICA_ID} content={pistaUnicaContent} hostCanPlay>
            {(session) => <PistaGame session={session} />}
        </LiveLobby>
    );
}

function PistaGame({ session }: { session: LiveSession<string> }) {
    const { code, hostSeat } = session;
    const engine = usePistaEngine(session);
    const { state } = engine;

    const hostPlays = state.players.some((player) => player.seat === hostSeat?.seat);
    useCue(
        'success',
        !hostPlays && state.phase === 'final' && hitsOf(state.track) > 0,
        state.nonce,
    );

    if (hostSeat && hostPlays) {
        return (
            <LiveManifestProvider manifest={pistaUnicaManifest}>
                <PistaPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={engine.secretFor(hostSeat.seat)}
                    controls={<HostControls engine={engine} me={hostSeat.seat} />}
                />
            </LiveManifestProvider>
        );
    }

    const controls = <HostControls engine={engine} />;
    return (
        <LiveBoard
            manifest={pistaUnicaManifest}
            accentChip={acc.chip}
            round={state.phase === 'final' ? null : state.cardNumber}
            totalRounds={state.cards}
        >
            {state.phase === 'final' ? (
                <Final state={state} controls={controls} />
            ) : (
                <div className="flex w-full flex-col items-center gap-5 text-center short:gap-3 tv:gap-8">
                    <Stage key={state.nonce} state={state} />
                    {controls}
                </div>
            )}
        </LiveBoard>
    );
}

/** The television: the guesser can see it, so it never knows more than the guesser does. */
function Stage({ state }: { state: PistaState }) {
    const { phase, players, last } = state;
    const guesser = nameOf(players, state.guesser);
    useCue('reveal', phase === 'guess', state.nonce);
    useCue('success', phase === 'result' && last?.outcome === 'hit', state.nonce);
    useCue('fail', phase === 'result' && last?.outcome === 'miss', state.nonce);

    if (phase === 'result') return <Result state={state} />;

    if (phase === 'guess') {
        return (
            <>
                <Headline
                    eyebrow={cancelledLabel(state.cancelledCount)}
                    title={`${guesser}, ¿qué palabra es?`}
                />
                <ClueCards clues={state.clues} players={players} />
                <p className="text-sm text-gray-400 tv:text-xl">
                    Un solo intento. Los demás, cara de póker.
                </p>
            </>
        );
    }

    return (
        <>
            <Headline eyebrow={`Adivina ${guesser}`} title={waitingTitle(state)} />
            {phase === 'clues' && (
                <Countdown endsAt={state.endsAt} totalMs={state.clueSeconds * 1_000} size="lg" />
            )}
            {phase === 'compare' && (
                <Countdown endsAt={state.endsAt} totalMs={COMPARE_SECONDS * 1_000} size="lg" />
            )}
            {phase !== 'choose' && <Progress state={state} />}
            {last ? (
                <LastCard entry={last} players={players} />
            ) : (
                <p className="max-w-md text-balance text-sm text-gray-400 tv:max-w-2xl tv:text-xl">
                    Una pista de una palabra cada uno. Las que coincidan no llegan a {guesser}.
                </p>
            )}
            {state.track.length > 0 && <Track track={state.track} cards={state.cards} />}
        </>
    );
}

function Headline({ eyebrow, title }: { eyebrow: string; title: string }) {
    return (
        <div>
            <Eyebrow className={acc.text}>{eyebrow}</Eyebrow>
            <h2 className="mt-1 text-balance text-3xl font-extrabold text-white short:text-2xl tv:text-6xl">
                {title}
            </h2>
        </div>
    );
}

const waitingTitle = ({ phase, players, picker }: PistaState): string =>
    phase === 'choose'
        ? `${nameOf(players, picker)} está eligiendo la palabra`
        : phase === 'clues'
          ? 'Escribid la pista en el móvil'
          : 'Comparando las pistas';
