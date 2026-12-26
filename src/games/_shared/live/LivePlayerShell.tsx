'use client';

import { getManifest } from '@/games/registry';
import type { GameManifest } from '@/games/types';
import { useWakeLock } from '@/platform/device/use-wake-lock';
import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { RoomAuthError, RoomRejectedError, submitInput } from '@/platform/room/live-client';
import { usePlayerRoom } from '@/platform/room/use-player-room';
import { Button } from '@/platform/ui/Button';
import { ErrorBoundary } from '@/platform/ui/ErrorBoundary';
import { HowToPlayButton } from '@/platform/ui/HowToPlay';
import { JoinScreen } from '@/platform/ui/JoinScreen';
import { Loading } from '@/platform/ui/Loading';
import { RoomError } from '@/platform/ui/RoomError';
import { Screen, ScreenBody } from '@/platform/ui/Screen';
import { Surface } from '@/platform/ui/Surface';
import { TextInput } from '@/platform/ui/TextInput';
import { TopBar } from '@/platform/ui/TopBar';
import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ROSTER_ROUND } from './live-session';
import { LiveManifestProvider } from './PhoneStage';
import { RejoinContext } from './use-game-state';

/**
 * Shared phone shell for LIVE games. Handles everything before the game itself: validate the
 * code, claim a stable seat, ask the player's name once, and register that name in the room
 * roster (input round 0) so the host lobby lists them. Then it hands the game its
 * `{ code, seat, name }` and the game renders the live phases via `useGameState`.
 *
 * The name is remembered across games/rooms (a player types it once), and re-registered on every
 * mount, every time the phone comes back to the front and every time the lobby does. That
 * write is also how a phone learns its seat is dead (401: the room was re-created): it drops the
 * seat and starts over with a new one.
 *
 * A missing or dead code lands on the platform's `<JoinScreen>` — the same one screen every
 * other way in ends at — rather than a per-game form.
 */
export const NAME_KEY = 'quantum:player-name';
const MAX_NAME = 16;
const ROSTER_RETRY_MS = 2_000;
/** A room that rejects seats it has just given out is broken: don't claim them all. */
const MAX_RECLAIMS = 2;

interface LivePlayerShellProps {
    game: string;
    code: number | null;
    children: (session: {
        code: number;
        seat: number;
        name: string;
        seatToken: string;
    }) => ReactNode;
}

export function LivePlayerShell({ game, code, children }: LivePlayerShellProps) {
    const manifest = getManifest(game);
    const { status, seat, seatToken, releaseSeat, retry } = usePlayerRoom({ game, code });

    const [name, setName] = useState('');
    const [nameLoaded, setNameLoaded] = useState(false);

    // Load the remembered name once on mount (client-only).
    useEffect(() => {
        const stored = LocalStorageHelper.getLocalStorageItem<string>(NAME_KEY);
        if (stored) setName(stored);
        setNameLoaded(true);
    }, []);

    const reclaims = useRef(0);
    const [visit, setVisit] = useState(0);
    const rejoin = useCallback(() => setVisit((count) => count + 1), []);

    useWakeLock(status === 'ready');

    // Register (or refresh) this seat's name in the roster whenever we have all four, until it
    // gets there: a phone missing from the roster is a player missing from the game.
    useEffect(() => {
        if (code === null || seat === null || !seatToken || name.length === 0) return;
        let done = false;
        let timer: number | undefined;
        const register = async () => {
            window.clearTimeout(timer);
            try {
                await submitInput(game, code, ROSTER_ROUND, seat, { name }, seatToken);
                reclaims.current = 0;
            } catch (error: unknown) {
                if (done) return;
                if (error instanceof RoomAuthError) {
                    if (reclaims.current >= MAX_RECLAIMS) return;
                    reclaims.current += 1;
                    releaseSeat();
                } else if (!(error instanceof RoomRejectedError)) {
                    window.clearTimeout(timer);
                    timer = window.setTimeout(() => void register(), ROSTER_RETRY_MS);
                }
            }
        };
        const onVisible = () => {
            if (document.visibilityState === 'visible') void register();
        };
        void register();
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            done = true;
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [game, code, seat, seatToken, name, visit, releaseSeat]);

    if (code === null) {
        return <JoinScreen />;
    }

    if (status === 'loading' || !nameLoaded) {
        return <Loading label="Entrando en la partida…" />;
    }

    if (status === 'offline') {
        return (
            <RoomError
                emoji="📡"
                title="Sin conexión"
                message="No conseguimos entrar en la sala. Tu sitio te espera: en cuanto vuelva la conexión, entras solo."
                onRetry={retry}
            />
        );
    }

    if (status === 'full') {
        return (
            <RoomError
                emoji="🈵"
                title="La sala está llena"
                message="Por ella ha pasado ya demasiada gente. Pídele al anfitrión que abra una sala nueva."
                onRetry={retry}
            />
        );
    }

    // Unknown/expired code → back to the one join screen, told why.
    if (status !== 'ready' || seat === null || seatToken === null || !manifest) {
        return (
            <JoinScreen
                initialError={status === 'closed' ? 'closed' : 'unknown'}
                here={{ path: `/join/${game}?code=${code}`, retry }}
            />
        );
    }

    if (name.length === 0) {
        return <NameForm manifest={manifest} onSubmit={setName} />;
    }

    // Every `<PhoneStage>` a live game renders — in any phase of any game — reads
    // the manifest from here, so the phone's top bar is identical to the host's and to the four
    // secret-card games'.
    return (
        <LiveManifestProvider manifest={manifest}>
            <RejoinContext.Provider value={rejoin}>
                <ErrorBoundary>{children({ code, seat, name, seatToken })}</ErrorBoundary>
            </RejoinContext.Provider>
        </LiveManifestProvider>
    );
}

/** One-time name entry. Persists the name globally so the player only types it once, ever. */
export function NameForm({
    manifest,
    onSubmit,
}: {
    manifest: GameManifest;
    onSubmit: (name: string) => void;
}) {
    const [draft, setDraft] = useState('');
    const trimmed = draft.trim().slice(0, MAX_NAME);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (trimmed.length === 0) return;
        LocalStorageHelper.setLocalStorageItem(NAME_KEY, trimmed);
        onSubmit(trimmed);
    };

    return (
        // The one page rail so the chrome spans it; the card is what's capped, at the arcade's one
        // `card` width. The rules button is here for the same reason it is on every other game
        // screen: this is the first thing a player sees of a game they may never have played.
        <Screen>
            <TopBar
                emoji={manifest.emoji}
                title={manifest.name}
                right={<HowToPlayButton manifest={manifest} />}
            />
            <ScreenBody>
                <Surface as="section" className="flex w-full flex-col gap-6 p-6 text-center sm:p-8">
                    <div className="flex flex-col gap-2">
                        <h2 className="text-2xl font-bold text-white">¿Cómo te llamas?</h2>
                        <p className="text-sm text-gray-400">
                            Es el nombre que verá el resto en la pantalla.
                        </p>
                    </div>
                    <form onSubmit={submit} className="flex flex-col gap-3">
                        <TextInput
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            maxLength={MAX_NAME}
                            autoFocus
                            placeholder="Tu nombre"
                            aria-label="Tu nombre"
                        />
                        <Button
                            type="submit"
                            variant="primary"
                            fullWidth
                            isDisabled={trimmed.length === 0}
                        >
                            Entrar
                        </Button>
                    </form>
                </Surface>
            </ScreenBody>
        </Screen>
    );
}
