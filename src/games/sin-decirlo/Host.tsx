'use client';

import { Podium } from '@/platform/ui/Podium';
import { HostActions } from '../_shared/live/HostActions';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { hitsLabel, listNames, pointsLabel } from '../_shared/text';
import { Card, sinDecirloContent } from './content';
import {
    bestDescribers,
    countOf,
    otherTeam,
    outcomesOf,
    SinDecirloState,
    teamMembers,
    TEAMS,
    winnerOf,
} from './domain';
import { HostControls } from './HostControls';
import { acc, TEAM_LOOK } from './look';
import { SIN_DECIRLO_ID, sinDecirloManifest } from './manifest';
import { Clock, Score, TurnLabel, TurnReview, TurnTally } from './parts';
import { SinDecirloPhoneView } from './Player';
import { Setup } from './Setup';
import { SinDecirloEngine, useSinDecirloEngine } from './use-sin-decirlo-engine';
import { useClockCues, useCueOnIncrease } from './use-turn-cues';

/** Sin decirlo host: gather players in the lobby, then run the game behind whichever view fits. */
export function SinDecirloHost() {
    return (
        <LiveLobby game={SIN_DECIRLO_ID} content={sinDecirloContent} hostCanPlay>
            {(session) => <SinDecirloGame session={session} />}
        </LiveLobby>
    );
}

function SinDecirloGame({ session }: { session: LiveSession<Card> }) {
    const { code, hostSeat } = session;
    const engine = useSinDecirloEngine(session);
    const { state } = engine;

    // The host is one of the players: from here on this device is their phone, plus the buttons
    // that keep the game moving. Making the teams is still the host's job.
    const hostPlays = state.players.some((player) => player.seat === hostSeat?.seat);
    if (hostSeat && hostPlays && state.phase !== 'setup') {
        return (
            <LiveManifestProvider manifest={sinDecirloManifest}>
                <SinDecirloPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={engine.secretOf(hostSeat.seat)}
                    onReview={engine.review}
                    controls={<HostControls engine={engine} seat={hostSeat.seat} />}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={sinDecirloManifest}
            accentChip={acc.chip}
            round={state.phase === 'setup' || state.phase === 'final' ? null : state.round}
            totalRounds={state.tieBreak ? null : state.totalRounds}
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
                <div className="flex w-full flex-col items-center gap-6 text-center short:gap-3">
                    <Stage engine={engine} />
                    <HostControls engine={engine} />
                </div>
            )}
        </LiveBoard>
    );
}

function Stage({ engine }: { engine: SinDecirloEngine }) {
    const { state } = engine;
    const outcomes = outcomesOf(state.plays);
    useCue('turn', state.phase === 'ready', state.nonce);
    useCueOnIncrease(countOf(outcomes, 'hit'), 'lock');
    useCueOnIncrease(countOf(outcomes, 'buzz'), 'fail');
    useClockCues(state.endsAt);

    if (state.phase === 'review') return <TurnReview state={state} onChange={engine.review} />;

    const rivals = TEAM_LOOK[otherTeam(state.activeTeam)];
    if (state.phase === 'ready') {
        const guessers = teamMembers(state, state.activeTeam).filter(
            ({ seat }) => seat !== state.describer.seat,
        );
        return (
            <>
                <TurnLabel state={state} />
                <span aria-hidden="true" className="text-7xl short:text-5xl tv:text-8xl">
                    🤐
                </span>
                <p className="text-balance text-4xl font-extrabold text-white short:text-3xl tv:text-7xl">
                    Le toca a {state.describer.name}
                </p>
                <p className="max-w-2xl text-balance text-gray-300 tv:max-w-4xl tv:text-2xl">
                    {guessers.length === 1 ? 'Adivina' : 'Adivinan'}{' '}
                    {listNames(guessers.map(({ name }) => name))}. Vigila el{' '}
                    <span className={rivals.text}>{rivals.name}</span>. El tiempo empieza cuando{' '}
                    {state.describer.name} pulse en su móvil.
                </p>
                <Score state={state} />
            </>
        );
    }
    return (
        <>
            <TurnLabel state={state} />
            <Clock state={state} size="lg" />
            <TurnTally state={state} />
            <Score state={state} />
        </>
    );
}

function Final({
    state,
    onRestart,
    onLobby,
}: {
    state: SinDecirloState;
    onRestart: () => void;
    onLobby: () => void;
}) {
    const winner = winnerOf(state.scores);
    const best = bestDescribers(state);
    const top = Math.max(...state.scores);
    useCue('success', top > 0, 'final');
    return (
        <>
            <Podium
                accent={acc}
                label={winner === null ? 'Ni para ti ni para mí' : 'Los que mejor se entienden'}
                title={winner === null ? '¡Empate!' : TEAM_LOOK[winner].name}
                caption={pointsLabel(top)}
                entries={TEAMS.map((team) => ({
                    id: team,
                    name: TEAM_LOOK[team].name,
                    score: state.scores[team],
                    unit: 'pts',
                })).sort((a, b) => b.score - a.score)}
                onRestart={onRestart}
            />
            <div className="flex shrink-0 flex-col items-center gap-3 pt-3 text-center">
                {best && (
                    <p className="text-sm text-gray-300 tv:text-xl">
                        Pico de oro: {listNames(best.names)}, {hitsLabel(best.hits)}.
                    </p>
                )}
                <HostActions
                    secondary={[{ label: 'Cambiar jugadores u opciones', onPress: onLobby }]}
                />
            </div>
        </>
    );
}
