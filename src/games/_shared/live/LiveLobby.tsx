'use client';

import { getManifest } from '@/games/registry';
import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { submitInput } from '@/platform/room/live-client';
import { claimSeat, openRoom, resumeRoom } from '@/platform/room/room-client';
import type { SeatClaim } from '@/platform/room/tokens';
import { useLiveInputs } from '@/platform/room/use-live-room';
import { isSeatClaim, seatStorageKey } from '@/platform/room/use-player-room';
import { useHeartbeat } from '@/platform/room/use-presence';
import { Button } from '@/platform/ui/Button';
import { HostLobby } from '@/platform/ui/HostLobby';
import { LobbyPanel } from '@/platform/ui/LobbyPanel';
import { Loading } from '@/platform/ui/Loading';
import { RoomError } from '@/platform/ui/RoomError';
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BiJoystick, BiPlay } from 'react-icons/bi';
import { accentOf } from '../accents';
import {
    LIVE_ROOM_PAYLOAD,
    LivePlayer,
    ROSTER_ROUND,
    RosterEntry,
    rosterFromInputs,
} from './live-session';
import { NAME_KEY, NameForm } from './LivePlayerShell';

/**
 * Shared host lobby for LIVE, phase-based games (La Bomba, Chispas, Sintonía). It owns the part
 * every live game shares — open the room, show the way in, and gather the roster of named
 * players in real time — then hands control to the game once the host presses "Empezar":
 *
 *   creating → lobby (shared <HostLobby>) → started (renders `children`)
 *
 * All the chrome — layout, QR + code, how-to-play, home — now comes from the platform's
 * `<HostLobby>`, which the per-player games use too, so every game in the arcade waits in a
 * lobby that looks and behaves identically. What is left here is only what is genuinely
 * live-specific: the roster channel and the start gate.
 *
 * The code is minted by the SERVER (`openRoom`) and persisted with the host token, so a host
 * reload resumes the same lobby (`resumeRoom`).
 */
export interface HostSeat extends SeatClaim {
    name: string;
}

interface LiveLobbyProps {
    game: string;
    minPlayers: number;
    maxPlayers: number;
    /**
     * Offer «Yo también juego»: this device claims a real seat, like any phone. Only for games
     * that can hide their board behind the host's own player view.
     */
    hostCanPlay?: boolean;
    /**
     * Rendered once the host starts, with the room code, host token, roster snapshot and — if the
     * host is playing too — the seat this device holds.
     */
    children: (session: {
        code: number;
        players: LivePlayer[];
        hostToken: string;
        hostSeat: HostSeat | null;
    }) => ReactNode;
}

type Phase = 'creating' | 'lobby' | 'started' | 'error';

const storageKey = (game: string) => `quantum:live-host:${game}`;

interface PersistedLobby {
    code: number;
    hostToken?: string;
    /** «Yo también juego» was pressed in this room. */
    hostPlays?: boolean;
}

const storedName = (): string => LocalStorageHelper.getLocalStorageItem<string>(NAME_KEY) ?? '';

export function LiveLobby({
    game,
    minPlayers,
    maxPlayers,
    hostCanPlay = false,
    children,
}: LiveLobbyProps) {
    const manifest = getManifest(game);
    const acc = accentOf(manifest?.accent ?? 'purple');
    const [phase, setPhase] = useState<Phase>('creating');
    const [code, setCode] = useState<number | null>(null);
    const [hostToken, setHostToken] = useState<string | null>(null);
    const [startedPlayers, setStartedPlayers] = useState<LivePlayer[]>([]);
    const [hostSeat, setHostSeat] = useState<HostSeat | null>(null);
    const [askingName, setAskingName] = useState(false);
    const [joining, setJoining] = useState(false);
    const [joinError, setJoinError] = useState(false);

    // The roster poll must not start until the host token is KNOWN-GOOD. On a fresh room that is
    // immediate; on a resume it is only true once `resumeRoom` has settled and we've adopted any
    // re-minted token. Polling before then would 401 with the stale token and trip the
    // `onUnauthorized` backstop — which would open a DIFFERENT fresh room and orphan the code the
    // host is already showing. This gate is what keeps the resume path and that backstop from
    // racing each other.
    const [pollReady, setPollReady] = useState(false);

    const startNewRoom = useCallback(async () => {
        setPhase('creating');
        setPollReady(false);
        // Any seat this device held was in the room we are leaving.
        setHostSeat(null);
        try {
            // The SERVER allocates the code: only it can see every game's reservations, and a
            // code now has to name exactly one room across the whole arcade.
            const { code: fresh, hostToken: token } = await openRoom(game, LIVE_ROOM_PAYLOAD);
            // Persist the host capability with the code so a reload resumes as the host.
            LocalStorageHelper.setLocalStorageItem(storageKey(game), {
                code: fresh,
                hostToken: token,
            });
            setCode(fresh);
            setHostToken(token);
            setPhase('lobby');
            // Freshly minted token — safe to poll at once.
            setPollReady(true);
        } catch {
            setPhase('error');
        }
    }, [game]);

    /** Take a seat as one more player: same claim, same storage slot, same roster as a phone. */
    const takeSeat = useCallback(
        async (roomCode: number, token: string, name: string) => {
            const key = seatStorageKey(game, roomCode);
            const stored = LocalStorageHelper.getLocalStorageItem<unknown>(key);
            const claim = isSeatClaim(stored) ? stored : await claimSeat(game, roomCode);
            LocalStorageHelper.setLocalStorageItem(key, claim);
            await submitInput(game, roomCode, ROSTER_ROUND, claim.seat, { name }, claim.token);
            LocalStorageHelper.setLocalStorageItem<PersistedLobby>(storageKey(game), {
                code: roomCode,
                hostToken: token,
                hostPlays: true,
            });
            setHostSeat({ ...claim, name });
        },
        [game],
    );

    const joinAsPlayer = async (name: string) => {
        setAskingName(false);
        if (code === null || !hostToken || joining) return;
        setJoining(true);
        setJoinError(false);
        try {
            await takeSeat(code, hostToken, name);
        } catch {
            setJoinError(true);
        } finally {
            setJoining(false);
        }
    };

    // A playing host is one more phone in the room, so it is counted like one.
    useHeartbeat({ game, code: hostSeat ? code : null });

    // Resume a persisted lobby on mount, else open a fresh room. Guard StrictMode's
    // double-invoke so we never burn two codes.
    const bootedRef = useRef(false);
    useEffect(() => {
        if (bootedRef.current) return;
        bootedRef.current = true;
        const persisted = LocalStorageHelper.getLocalStorageItem<PersistedLobby>(storageKey(game));
        // Resume only with a stored host token (a pre-token entry can't act as host → fresh room).
        if (persisted?.code && persisted.hostToken) {
            const knownToken = persisted.hostToken;
            // Show the code/QR immediately (a reloading host wants to see it at once), but hold the
            // roster poll until the token is confirmed — see `pollReady`.
            setCode(persisted.code);
            setHostToken(persisted.hostToken);
            setPhase('lobby');
            // Re-ensure the room AND its code reservation — either may have lapsed past its TTL.
            resumeRoom(game, persisted.code, LIVE_ROOM_PAYLOAD)
                .then(({ hostToken: minted }) => {
                    // A token comes back ONLY when this call actually re-created the room, i.e.
                    // the old one had expired. The server minted a fresh host capability with it,
                    // so the token we persisted is now worthless: adopt the new one, or every
                    // roster poll would 401 and the lobby would never fill.
                    if (minted) {
                        setHostToken(minted);
                        LocalStorageHelper.setLocalStorageItem<PersistedLobby>(storageKey(game), {
                            ...persisted,
                            hostToken: minted,
                        });
                        // The seats died with the old room: the claim stored here names nobody.
                        LocalStorageHelper.removeLocalStorageItem(
                            seatStorageKey(game, persisted.code),
                        );
                    }
                    const name = storedName();
                    if (hostCanPlay && persisted.hostPlays && name) {
                        return takeSeat(persisted.code, minted ?? knownToken, name);
                    }
                })
                // Neither a failed resume nor a failed seat may take the lobby down with it.
                .catch(() => {})
                // Whether the room survived (kept our token) or was re-created (adopted the new
                // one), the token in state is now the right one, so it is safe to start polling.
                // Even on a network failure we release the gate: the `onUnauthorized` backstop then
                // covers a genuinely-dead token, which is the only case left it can fire for.
                .finally(() => setPollReady(true));
        } else {
            void startNewRoom();
        }
    }, [game, startNewRoom, hostCanPlay, takeSeat]);

    // Live roster: phones register `{ name }` under their seat as they join.
    const rosterInputs = useLiveInputs<RosterEntry>({
        game,
        code,
        round: ROSTER_ROUND,
        active: phase === 'lobby' && pollReady,
        hostToken,
        // Backstop only: with `pollReady` gating the start, the token is known-good by the time we
        // poll, so this can fire only if a capability dies UNDER us mid-lobby. Nobody has joined
        // yet, so opening a fresh room is the right recovery — better than a roster that can never
        // fill.
        onUnauthorized: () => void startNewRoom(),
    });
    // The host's own seat counts from the moment it is claimed: the roster poll may take a second
    // to bring it back, and a game started in between would leave the host out of it.
    const players = useMemo(
        () =>
            rosterFromInputs(
                hostSeat
                    ? { ...rosterInputs, [hostSeat.seat]: { name: hostSeat.name } }
                    : rosterInputs,
            ),
        [rosterInputs, hostSeat],
    );

    const start = useCallback(() => {
        setStartedPlayers(players);
        setPhase('started');
    }, [players]);

    if (phase === 'error' || !manifest) {
        return (
            <RoomError message="No se pudo crear la sala." onRetry={() => void startNewRoom()} />
        );
    }

    if (phase === 'started' && code !== null && hostToken !== null) {
        return <>{children({ code, players: startedPlayers, hostToken, hostSeat })}</>;
    }

    if (phase === 'creating' || code === null) {
        return <Loading label="Creando la sala…" />;
    }

    if (askingName) {
        return <NameForm manifest={manifest} onSubmit={(name) => void joinAsPlayer(name)} />;
    }

    // Lobby. The minimum-players requirement lives IN the button rather than in a caption under
    // it: a disabled control should say what it is waiting for, instead of making the host read
    // a separate line to find out why it's grey.
    const missing = minPlayers - players.length;
    const ready = missing <= 0;

    return (
        <HostLobby manifest={manifest} code={code}>
            <LobbyPanel
                names={players.map((player) => player.name)}
                min={minPlayers}
                max={maxPlayers}
                accentChip={acc.chip}
                action={
                    <Button
                        variant="accent"
                        accentClass={acc.solidButton}
                        fullWidth
                        startContent={ready ? <BiPlay size={22} /> : undefined}
                        onPress={start}
                        isDisabled={!ready || joining}
                    >
                        {ready
                            ? 'Empezar partida'
                            : `Faltan ${missing} ${missing === 1 ? 'jugador' : 'jugadores'}`}
                    </Button>
                }
                footer={
                    hostCanPlay && (
                        <>
                            {hostSeat ? (
                                <p className="text-center text-xs text-gray-400">
                                    Tú también juegas, {hostSeat.name}. Este dispositivo será tu
                                    mando.
                                </p>
                            ) : (
                                <Button
                                    variant="secondary"
                                    fullWidth
                                    isDisabled={
                                        joining || !pollReady || players.length >= maxPlayers
                                    }
                                    startContent={<BiJoystick size={20} />}
                                    onPress={() => {
                                        const name = storedName();
                                        if (name) void joinAsPlayer(name);
                                        else setAskingName(true);
                                    }}
                                >
                                    Yo también juego
                                </Button>
                            )}
                            {joinError && (
                                <p className="text-center text-xs text-amber-300">
                                    No se pudo reclamar un asiento. Inténtalo de nuevo.
                                </p>
                            )}
                        </>
                    )
                }
            />
        </HostLobby>
    );
}
