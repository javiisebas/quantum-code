'use client';

import { getManifest } from '@/games/registry';
import type { GameContent, GameManifest } from '@/games/types';
import { useWakeLock } from '@/platform/device/use-wake-lock';
import { reportGameEvent } from '@/platform/events';
import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { RoomAuthError, submitInput } from '@/platform/room/live-client';
import { claimSeat, deleteRoom, openRoom, resumeRoom } from '@/platform/room/room-client';
import type { SeatClaim } from '@/platform/room/tokens';
import { useLiveInputs, usePublishedState } from '@/platform/room/use-live-room';
import { isSeatClaim, seatStorageKey } from '@/platform/room/use-player-room';
import { Button } from '@/platform/ui/Button';
import { ConfirmModal } from '@/platform/ui/ConfirmModal';
import { ErrorBoundary } from '@/platform/ui/ErrorBoundary';
import { HostLobby } from '@/platform/ui/HostLobby';
import { LobbyPanel } from '@/platform/ui/LobbyPanel';
import { Loading } from '@/platform/ui/Loading';
import { useModal } from '@/platform/ui/modal-context';
import { RoomError } from '@/platform/ui/RoomError';
import { Screen, ScreenBody } from '@/platform/ui/Screen';
import { Surface } from '@/platform/ui/Surface';
import { TopBar } from '@/platform/ui/TopBar';
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BiJoystick, BiPlay } from 'react-icons/bi';
import { accentOf } from '../accents';
import { useGameOptions } from '../options';
import { listNames } from '../text';
import { HostSessionProvider } from './host-session';
import {
    bucketsOf,
    HostSeat,
    LIVE_ROOM_PAYLOAD,
    LivePlayer,
    LiveSession,
    LOBBY_STATE,
    LobbyState,
    nextEpoch,
    readRemovedPlayers,
    RemovedPlayers,
    ROSTER_ROUND,
    RosterEntry,
    rosterFromInputs,
    splitRoster,
} from './live-session';
import { NAME_KEY, NameForm } from './LivePlayerShell';
import {
    createGameRecorder,
    GameRecorder,
    isRecentGame,
    readSavedGame,
    SAVED_GAME_VERSION,
    SavedGame,
} from './saved-game';

/**
 * Shared host lobby for the LIVE, phase-based games. It opens the room, shows the way in, gathers
 * the named players in real time and holds the options; then it hands a `LiveSession` to the game:
 *
 *   creating → lobby (shared <HostLobby>) → started (renders `children`) → lobby again…
 *
 * The code is minted by the SERVER (`openRoom`) and persisted with the host token, so a host
 * reload resumes the same room, and the game that was on in it (see `saved-game.ts`).
 */
interface LiveLobbyProps<T> {
    game: string;
    /** The game's cards, for the options window and `session.options`. */
    content?: GameContent<T>;
    /**
     * Offer «Yo juego»: this device claims a real seat, like any phone. Only for games
     * that can hide their board behind the host's own player view.
     */
    hostCanPlay?: boolean;
    /** Default to the manifest's. */
    minPlayers?: number;
    maxPlayers?: number;
    /** Rendered once the host starts, or as soon as a reload finds a game under way. */
    children: (session: LiveSession<T>) => ReactNode;
}

type Phase =
    | 'creating'
    | 'lobby'
    /** There is a saved game and the server is being asked whether its room is still alive. */
    | 'restoring'
    /** There is a saved game but the server could not say whether its room is alive. */
    | 'offline'
    /** The saved game is from a while ago: ask before jumping into it. */
    | 'offer'
    | 'started'
    | 'error';

const lobbyKey = (game: string) => `quantum:live-host:${game}`;
const sessionKey = (game: string) => `quantum:live-session:${game}`;
const removedKey = (game: string) => `quantum:live-removed:${game}`;
const epochKey = (game: string) => `quantum:live-epoch:${game}`;

interface PersistedLobby {
    code: number;
    hostToken: string;
    /** «Yo juego» was pressed in this room. */
    hostPlays?: boolean;
}

/** One game being played in the room. */
interface Run {
    epoch: number;
    players: LivePlayer[];
    hostSeat: HostSeat | null;
    saved: unknown;
    recorder: GameRecorder;
}

const storedName = (): string => LocalStorageHelper.getLocalStorageItem<string>(NAME_KEY) ?? '';

const storedClaim = (game: string, code: number): SeatClaim | null => {
    const stored = LocalStorageHelper.getLocalStorageItem<unknown>(seatStorageKey(game, code));
    return isSeatClaim(stored) ? stored : null;
};

export function LiveLobby<T = unknown>(props: LiveLobbyProps<T>) {
    const manifest = getManifest(props.game);
    if (!manifest) return <RoomError message="Este juego no existe." />;
    return <LiveRoom {...props} manifest={manifest} />;
}

function LiveRoom<T>({
    game,
    manifest,
    content,
    hostCanPlay = false,
    minPlayers = manifest.minPlayers,
    maxPlayers = manifest.maxPlayers,
    children,
}: LiveLobbyProps<T> & { manifest: GameManifest }) {
    const acc = accentOf(manifest.accent);
    const { openModal } = useModal();
    const { options, summary, ready: optionsReady, edit } = useGameOptions<T>(manifest, content);

    const [phase, setPhase] = useState<Phase>('creating');
    const [code, setCode] = useState<number | null>(null);
    const [hostToken, setHostToken] = useState<string | null>(null);
    const [run, setRun] = useState<Run | null>(null);
    const [finished, setFinished] = useState(false);
    const [offered, setOffered] = useState<SavedGame | null>(null);
    const [hostSeat, setHostSeat] = useState<HostSeat | null>(null);
    const [askingName, setAskingName] = useState(false);
    const [joining, setJoining] = useState(false);
    const [joinError, setJoinError] = useState(false);
    /** Who played the last game here: the roster until the server repeats it. */
    const [knownPlayers, setKnownPlayers] = useState<LivePlayer[]>([]);
    /** Who the host has taken out of this room. */
    const [removedPlayers, setRemovedPlayers] = useState<LivePlayer[]>([]);
    /** The room is older than this lobby: phones may be showing a game that is over. */
    const [reopened, setReopened] = useState(false);

    // The roster must not be asked for until the host token is KNOWN-GOOD: at once on a fresh
    // room, after `resumeRoom` on a resumed one. Asking before would 401 with the stale token and
    // trip `onUnauthorized`, which opens a DIFFERENT room and orphans the code already on screen.
    const [pollReady, setPollReady] = useState(false);

    useWakeLock(phase === 'lobby' || phase === 'started');

    const forgetGame = useCallback(() => {
        LocalStorageHelper.removeLocalStorageItem(sessionKey(game));
        setOffered(null);
        setRun(null);
        setFinished(false);
    }, [game]);

    /** Nothing from the previous room is worth anything in the next one. */
    const forgetRoom = useCallback(() => {
        forgetGame();
        setHostSeat(null);
        setKnownPlayers([]);
        setRemovedPlayers([]);
        LocalStorageHelper.removeLocalStorageItem(removedKey(game));
        setReopened(false);
    }, [game, forgetGame]);

    const startNewRoom = useCallback(async () => {
        setPhase('creating');
        setPollReady(false);
        forgetRoom();
        try {
            // The SERVER allocates the code: only it can see every game's reservations, and a
            // code now has to name exactly one room across the whole arcade.
            const opened = await openRoom(game, LIVE_ROOM_PAYLOAD);
            if (!opened.hostToken) throw new Error('Room opened without a host token');
            // Persist the host capability with the code so a reload resumes as the host.
            LocalStorageHelper.setLocalStorageItem<PersistedLobby>(lobbyKey(game), {
                code: opened.code,
                hostToken: opened.hostToken,
            });
            setCode(opened.code);
            setHostToken(opened.hostToken);
            setPhase('lobby');
            setPollReady(true);
        } catch {
            setPhase('error');
        }
    }, [game, forgetRoom]);

    const abandonRoom = useCallback(() => {
        if (code !== null && hostToken) void deleteRoom(game, code, hostToken).catch(() => {});
        void startNewRoom();
    }, [game, code, hostToken, startNewRoom]);

    /** Take a seat as one more player: same claim, same storage slot, same roster as a phone. */
    const takeSeat = useCallback(
        async (roomCode: number, token: string, name: string) => {
            const register = async (): Promise<SeatClaim> => {
                const claim = storedClaim(game, roomCode) ?? (await claimSeat(game, roomCode));
                LocalStorageHelper.setLocalStorageItem(seatStorageKey(game, roomCode), claim);
                await submitInput(game, roomCode, ROSTER_ROUND, claim.seat, { name }, claim.token);
                return claim;
            };
            let claim: SeatClaim;
            try {
                claim = await register();
            } catch (error: unknown) {
                if (!(error instanceof RoomAuthError)) throw error;
                // The stored seat is from a room that no longer exists. Take another, once.
                LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, roomCode));
                claim = await register();
            }
            LocalStorageHelper.setLocalStorageItem<PersistedLobby>(lobbyKey(game), {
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

    /** Put a game on the screen, new (`saved` null) or recovered. */
    const play = useCallback(
        (
            room: { code: number; hostToken: string },
            { epoch, players, hostSeat: seat }: Pick<SavedGame, 'epoch' | 'players' | 'hostSeat'>,
            saved: unknown,
        ) => {
            const announce = (type: 'game.started' | 'game.ended', meta?: Record<string, number>) =>
                void reportGameEvent({
                    game,
                    code: room.code,
                    hostToken: room.hostToken,
                    type,
                    meta: { players: players.length, ...meta },
                });
            setRun({
                epoch,
                players,
                hostSeat: seat,
                saved,
                recorder: createGameRecorder({
                    write: (engine) =>
                        LocalStorageHelper.setLocalStorageItem<SavedGame>(sessionKey(game), {
                            version: SAVED_GAME_VERSION,
                            code: room.code,
                            epoch,
                            savedAt: Date.now(),
                            players,
                            hostSeat: seat,
                            engine,
                        }),
                    clear: () => LocalStorageHelper.removeLocalStorageItem(sessionKey(game)),
                    onRematch: () => {
                        setFinished(false);
                        announce('game.started');
                    },
                    onEnd: (meta) => {
                        setFinished(true);
                        announce('game.ended', meta);
                    },
                }),
            });
            setHostSeat(seat);
            setKnownPlayers(players);
            setFinished(false);
            setOffered(null);
            setPhase('started');
            if (saved === null) announce('game.started');
        },
        [game],
    );

    const toLobby = useCallback(() => {
        forgetGame();
        setReopened(true);
        setPhase('lobby');
    }, [forgetGame]);

    /** Back into the room this device was hosting, and into its game if there was one. */
    const resume = useCallback(
        async (persisted: PersistedLobby) => {
            const { code: roomCode } = persisted;
            const saved = readSavedGame(
                LocalStorageHelper.getLocalStorageItem<unknown>(sessionKey(game)),
                { code: roomCode, now: Date.now() },
            );
            const name = storedName();
            const claim = storedClaim(game, roomCode);
            const plays = hostCanPlay && persisted.hostPlays === true && name.length > 0;

            // The code, the QR and the host's own seat need no network to be back on screen.
            setCode(roomCode);
            setHostToken(persisted.hostToken);
            setRemovedPlayers(
                readRemovedPlayers(
                    LocalStorageHelper.getLocalStorageItem<unknown>(removedKey(game)),
                    roomCode,
                ),
            );
            if (plays && claim) setHostSeat({ ...claim, name });
            setPhase(saved ? 'restoring' : 'lobby');

            let token = persisted.hostToken;
            let alive = true;
            try {
                // Re-ensures the room AND its code reservation: either may have lapsed.
                const { hostToken: minted } = await resumeRoom(game, roomCode, LIVE_ROOM_PAYLOAD);
                if (minted) {
                    // A token comes back ONLY when this call re-created the room. The one we kept
                    // is worthless, and so are every seat and the game that was on.
                    token = minted;
                    alive = false;
                    LocalStorageHelper.setLocalStorageItem<PersistedLobby>(lobbyKey(game), {
                        ...persisted,
                        hostToken: minted,
                    });
                    LocalStorageHelper.removeLocalStorageItem(seatStorageKey(game, roomCode));
                    forgetRoom();
                    setHostToken(minted);
                    setPhase('lobby');
                }
            } catch {
                if (saved) {
                    setPhase('offline');
                    return;
                }
                // Without a game to protect the lobby stays up; if the token turns out to be
                // dead, `onUnauthorized` opens another room.
            }

            // Even a re-created room may have phones in it, still showing the game that was on.
            setReopened(true);
            setPollReady(true);
            if (saved && alive) {
                if (isRecentGame(saved, Date.now())) {
                    play({ code: roomCode, hostToken: token }, saved, saved.engine);
                } else {
                    setOffered(saved);
                    setPhase('offer');
                }
                return;
            }
            // A seat that can't be renewed must not take the lobby down with it.
            if (plays) await takeSeat(roomCode, token, name).catch(() => {});
        },
        [game, hostCanPlay, forgetRoom, play, takeSeat],
    );

    const boot = useCallback(() => {
        const persisted = LocalStorageHelper.getLocalStorageItem<Partial<PersistedLobby>>(
            lobbyKey(game),
        );
        if (persisted?.code && persisted.hostToken) {
            void resume({ ...persisted, code: persisted.code, hostToken: persisted.hostToken });
        } else {
            void startNewRoom();
        }
    }, [game, resume, startNewRoom]);

    // Guard StrictMode's double-invoke so we never burn two codes.
    const bootedRef = useRef(false);
    useEffect(() => {
        if (bootedRef.current) return;
        bootedRef.current = true;
        boot();
    }, [boot]);

    // Live roster: phones register `{ name }` under their seat as they join.
    const rosterInputs = useLiveInputs<RosterEntry>({
        game,
        code,
        round: ROSTER_ROUND,
        active: phase === 'lobby' && pollReady,
        hostToken,
        // Backstop only: `pollReady` means the token was good a moment ago, so this fires when a
        // capability dies UNDER us mid-lobby. Every seat died with it.
        onUnauthorized: () => void startNewRoom(),
    });
    // The host's own seat counts from the moment it is claimed, and whoever has just played from
    // the moment the lobby is back: the roster may take a second to say so itself.
    const { players, removed } = useMemo(() => {
        const known: Record<number, RosterEntry> = {};
        for (const { seat, name } of knownPlayers) known[seat] = { name };
        const own = hostSeat ? { [hostSeat.seat]: { name: hostSeat.name } } : {};
        return splitRoster(
            rosterFromInputs({ ...known, ...rosterInputs, ...own }),
            removedPlayers,
            hostSeat?.seat ?? null,
        );
    }, [knownPlayers, rosterInputs, hostSeat, removedPlayers]);

    const keepRemoved = (next: LivePlayer[]) => {
        if (code === null) return;
        setRemovedPlayers(next);
        LocalStorageHelper.setLocalStorageItem<RemovedPlayers>(removedKey(game), {
            code,
            players: next,
        });
    };
    const others = ({ seat }: LivePlayer) => removedPlayers.filter((out) => out.seat !== seat);

    usePublishedState<LobbyState>({
        game,
        code,
        state: LOBBY_STATE,
        hostToken,
        enabled: phase === 'lobby' && pollReady && reopened,
    });

    const start = () => {
        if (code === null || !hostToken) return;
        const epoch = nextEpoch(LocalStorageHelper.getLocalStorageItem<unknown>(epochKey(game)));
        LocalStorageHelper.setLocalStorageItem(epochKey(game), epoch);
        play({ code, hostToken }, { epoch, players: players.slice(0, maxPlayers), hostSeat }, null);
    };

    const session = useMemo<LiveSession<T> | null>(() => {
        if (!run || code === null || !hostToken) return null;
        return {
            code,
            hostToken,
            players: run.players,
            hostSeat: run.hostSeat,
            options,
            bucket: bucketsOf(run.epoch),
            saved: run.saved,
            save: run.recorder.save,
            finish: run.recorder.finish,
            toLobby,
        };
    }, [run, code, hostToken, options, toLobby]);

    if (phase === 'error') {
        return (
            <RoomError message="No se pudo crear la sala." onRetry={() => void startNewRoom()} />
        );
    }

    if (phase === 'offline') {
        return (
            <SavedGameCard
                manifest={manifest}
                title="No hemos podido volver a la sala"
                message="La partida está guardada en este dispositivo. Reinténtalo y seguís donde estabais."
                accentClass={acc.solidButton}
                resumeLabel="Reintentar"
                onResume={boot}
                onDiscard={() =>
                    openModal(
                        <ConfirmModal
                            title="¿Empezar de cero?"
                            message="Se pierde la partida guardada y se abre una sala nueva, con otro código. Quien quiera jugar tendrá que volver a entrar."
                            confirmLabel="Abrir sala nueva"
                            onConfirm={abandonRoom}
                        />,
                    )
                }
            />
        );
    }

    if (phase === 'restoring' || (phase === 'started' && !optionsReady)) {
        return <Loading label="Recuperando la partida…" />;
    }

    if (phase === 'started' && session) {
        return (
            <ErrorBoundary
                fallback={
                    <RoomError
                        title="Algo ha fallado"
                        message="La partida no puede seguir. Reinténtalo y volvéis a la sala, con la misma gente dentro."
                        onRetry={toLobby}
                    />
                }
            >
                <HostSessionProvider toLobby={toLobby} finished={finished}>
                    {children(session)}
                </HostSessionProvider>
            </ErrorBoundary>
        );
    }

    if (phase === 'creating' || code === null || !hostToken) {
        return <Loading label="Creando la sala…" />;
    }

    if (phase === 'offer' && offered) {
        return (
            <SavedGameCard
                manifest={manifest}
                title="Dejasteis una partida a medias"
                message={listNames(offered.players.map((player) => player.name))}
                accentClass={acc.solidButton}
                resumeLabel="Seguir con ella"
                onResume={() => play({ code, hostToken }, offered, offered.engine)}
                onDiscard={toLobby}
            />
        );
    }

    if (askingName) {
        return <NameForm manifest={manifest} onSubmit={(name) => void joinAsPlayer(name)} />;
    }

    // Lobby. The minimum-players requirement lives IN the button rather than in a caption under
    // it: a disabled control should say what it is waiting for, instead of making the host read
    // a separate line to find out why it's grey.
    const missing = minPlayers - players.length;
    const enough = missing <= 0;
    const canStartOver = reopened && players.length > 0;

    return (
        <HostLobby manifest={manifest} code={code}>
            <LobbyPanel
                players={players}
                ownSeat={hostSeat?.seat}
                onRemove={(player) => keepRemoved([...others(player), player])}
                removed={removed}
                onRestore={(player) => keepRemoved(others(player))}
                min={minPlayers}
                max={maxPlayers}
                accentChip={acc.chip}
                action={
                    <Button
                        variant="accent"
                        accentClass={acc.solidButton}
                        fullWidth
                        startContent={enough ? <BiPlay size={22} /> : undefined}
                        onPress={start}
                        isDisabled={!enough || joining || !optionsReady}
                    >
                        {enough
                            ? 'Empezar partida'
                            : missing === 1
                              ? 'Falta 1 jugador'
                              : `Faltan ${missing} jugadores`}
                    </Button>
                }
                footer={
                    <>
                        {joinError && (
                            <p className="text-center text-xs text-amber-300">
                                No se pudo reclamar un asiento. Inténtalo de nuevo.
                            </p>
                        )}
                        {(edit || canStartOver || (hostCanPlay && !hostSeat)) && (
                            <div className="flex gap-2">
                                {hostCanPlay && !hostSeat && (
                                    <Button
                                        variant="secondary"
                                        size="md"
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
                                        Yo juego
                                    </Button>
                                )}
                                {edit}
                                {canStartOver && (
                                    <Button
                                        variant="secondary"
                                        size="md"
                                        fullWidth
                                        onPress={() =>
                                            openModal(
                                                <ConfirmModal
                                                    title="¿Empezar de cero?"
                                                    message="Se abre una sala nueva, con otro código. Quien quiera jugar tendrá que volver a entrar."
                                                    confirmLabel="Abrir sala nueva"
                                                    onConfirm={abandonRoom}
                                                />,
                                            )
                                        }
                                    >
                                        Sala nueva
                                    </Button>
                                )}
                            </div>
                        )}
                        {(hostSeat || summary) && (
                            <p className="truncate text-center text-xs text-gray-400 tv:text-sm">
                                {[hostSeat && 'Este dispositivo es tu mando', summary]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                        )}
                    </>
                }
            />
        </HostLobby>
    );
}

/** A game is kept on this device: go on with it, or leave it behind. */
function SavedGameCard({
    manifest,
    title,
    message,
    accentClass,
    resumeLabel,
    onResume,
    onDiscard,
}: {
    manifest: GameManifest;
    title: string;
    message: string;
    accentClass: string;
    resumeLabel: string;
    onResume: () => void;
    onDiscard: () => void;
}) {
    return (
        <Screen>
            <TopBar emoji={manifest.emoji} title={manifest.name} />
            <ScreenBody>
                <Surface as="section" className="flex w-full flex-col gap-6 p-6 text-center sm:p-8">
                    <div className="flex flex-col gap-2">
                        <h2 className="text-2xl font-bold text-white">{title}</h2>
                        <p className="text-sm text-gray-400">{message}</p>
                    </div>
                    <div className="flex flex-col gap-3">
                        <Button
                            variant="accent"
                            accentClass={accentClass}
                            fullWidth
                            onPress={onResume}
                        >
                            {resumeLabel}
                        </Button>
                        <Button variant="secondary" fullWidth onPress={onDiscard}>
                            Empezar de cero
                        </Button>
                    </div>
                </Surface>
            </ScreenBody>
        </Screen>
    );
}
