'use client';

import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Countdown } from '@/platform/ui/Countdown';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { ReactNode } from 'react';
import { LiveBoard } from '../_shared/live/LiveBoard';
import type { LiveSession } from '../_shared/live/live-session';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { LiveManifestProvider } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { werewolfContent } from './content';
import { HostControls } from './HostControls';
import { acc } from './look';
import { WEREWOLF_ID, werewolfManifest } from './manifest';
import { Cast, Curiosities, News, NightProgress, Story, Tale, WinnerHero } from './parts';
import { WerewolfPhoneView } from './Player';
import { useNarrator } from './use-narrator';
import { useWerewolfEngine } from './use-werewolf-engine';
import type { WerewolfState } from './views';

/** Hombres Lobo host: gather the village in the lobby, then let this device be the narrator. */
export function WerewolfHost() {
    return (
        <LiveLobby game={WEREWOLF_ID} content={werewolfContent} hostCanPlay>
            {(session) => <WerewolfGame session={session} />}
        </LiveLobby>
    );
}

function WerewolfGame({ session }: { session: LiveSession<string> }) {
    const { code, hostSeat } = session;
    const engine = useWerewolfEngine(session);
    const { state, secrets } = engine;
    useNarrator(state.tale, engine.narrates);

    if (hostSeat && state.players.some((player) => player.seat === hostSeat.seat)) {
        return (
            <LiveManifestProvider manifest={werewolfManifest}>
                <WerewolfPhoneView
                    code={code}
                    seat={hostSeat.seat}
                    seatToken={hostSeat.token}
                    name={hostSeat.name}
                    state={state}
                    secret={secrets[hostSeat.seat] ?? null}
                    controls={<HostControls engine={engine} />}
                />
            </LiveManifestProvider>
        );
    }

    return (
        <LiveBoard
            manifest={werewolfManifest}
            accentChip={acc.chip}
            round={state.phase === 'cards' || state.phase === 'final' ? null : state.day}
            totalRounds={null}
        >
            <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-6 text-center [justify-content:safe_center] short:gap-4 tv:gap-10">
                <Stage state={state} />
                <HostControls engine={engine} />
            </div>
        </LiveBoard>
    );
}

const Glyph = ({ children }: { children: string }) => (
    <span aria-hidden="true" className="text-7xl short:text-5xl tv:text-9xl">
        {children}
    </span>
);

/** Who has done their part, where that gives nothing away; whoever is out stays crossed out. */
function Village({ state, asks }: { state: WerewolfState; asks: boolean }) {
    return (
        <PlayerChips
            accentChip={acc.chip}
            players={state.players.map(({ seat, name }) => ({
                seat,
                name,
                status: !state.alive.includes(seat)
                    ? 'out'
                    : !asks
                      ? undefined
                      : state.done.includes(seat)
                        ? 'ready'
                        : 'waiting',
            }))}
        />
    );
}

function Stage({ state }: { state: WerewolfState }): ReactNode {
    useCue('success', state.phase === 'final', state.nonce);
    useCue('turn', state.phase === 'night' || state.phase === 'vote', state.nonce);
    useCue('reveal', state.fallen.length > 0, state.nonce);
    const clock = <Countdown size="lg" endsAt={state.endsAt} totalMs={state.limitMs} />;

    switch (state.phase) {
        case 'cards':
            return (
                <>
                    <Glyph>🤫</Glyph>
                    <Tale>{state.tale}</Tale>
                    <Cast state={state} />
                    <Village state={state} asks />
                </>
            );
        case 'night':
        case 'dawn':
            return (
                <>
                    <Glyph>{state.phase === 'night' ? '🌙' : '🌌'}</Glyph>
                    <Tale>{state.tale}</Tale>
                    <NightProgress state={state} />
                    <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
                    <Village state={state} asks={false} />
                </>
            );
        case 'morning':
        case 'verdict':
        case 'shot':
            return <News key={state.nonce} state={state} />;
        case 'debate':
            return (
                <>
                    {clock}
                    <Tale>{state.tale}</Tale>
                    <Curiosities state={state} />
                    <Village state={state} asks={false} />
                    <Cast state={state} />
                </>
            );
        case 'vote':
            return (
                <>
                    {clock}
                    <Tale>{state.tale}</Tale>
                    <Village state={state} asks />
                </>
            );
        case 'hunter':
            return (
                <>
                    <Glyph>🏹</Glyph>
                    <Tale>{state.tale}</Tale>
                    {clock}
                </>
            );
        case 'final':
            return (
                <>
                    <ConfettiBurst colors={acc.confetti} intensity="final" />
                    <WinnerHero state={state} />
                    <Story state={state} />
                </>
            );
    }
}
