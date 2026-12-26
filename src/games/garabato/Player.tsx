'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button, FOCUS_RING_LIGHT } from '@/platform/ui/Button';
import { RankCard } from '@/platform/ui/Podium';
import { Segmented } from '@/platform/ui/Segmented';
import { TextInput } from '@/platform/ui/TextInput';
import { ClassnameHelper } from '@/platform/util/classnames';
import { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import { BiHeart, BiSolidHeart } from 'react-icons/bi';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { useTimeUp } from '../_shared/live/use-time-up';
import { listNames, pointsLabel } from '../_shared/text';
import {
    GarabatoState,
    leadersOf,
    MAX_TITLE_LENGTH,
    PhoneInput,
    PhoneSecret,
    rankOf,
    readTitle,
    standings,
    TitleInput,
    VoteInput,
} from './domain';
import { DrawPhone } from './DrawPhone';
import { Gallery } from './Gallery';
import { acc } from './look';
import { GARABATO_ID, garabatoManifest } from './manifest';
import { FavouriteTitle, Reveal, ShownSketch, SketchLabel, Waiting } from './parts';

/** Garabato phone: join + name, then this player's live view of the round. */
export function GarabatoPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={GARABATO_ID} code={code}>
            {(session) => <GarabatoPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function GarabatoPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<GarabatoState>({ game: GARABATO_ID, code });
    const secret = usePrivateState<PhoneSecret>({
        game: GARABATO_ID,
        code,
        round: state?.inputRound ?? 0,
        seat,
        seatToken,
        active: !!state && state.phase !== 'reveal' && state.phase !== 'blank',
    });
    const album = useAlbum(state, secret);

    if (!state) return <LiveWaiting name={session.name} emoji={garabatoManifest.emoji} />;
    return <GarabatoPhoneView {...session} state={state} secret={secret} album={album} />;
}

/** The drawings this phone has seen go by, for the gallery, plus the ones it had to ask for. */
function useAlbum(
    state: GarabatoState | null,
    secret: PhoneSecret | null,
): Readonly<Record<string, string>> {
    const [album, setAlbum] = useState<Readonly<Record<string, string>>>({});
    const picture = secret?.kind === 'picture' ? secret : state?.sketch;
    const id = picture?.id;
    const strokes = picture?.strokes;
    useEffect(() => {
        if (id === undefined || strokes === undefined) return;
        setAlbum((current) => (current[id] ? current : { ...current, [id]: strokes }));
    }, [id, strokes]);
    return album;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function GarabatoPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    album,
    controls,
}: Session & {
    state: GarabatoState;
    secret: PhoneSecret | null;
    album: Readonly<Record<string, string>>;
    /** The host's button, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: GARABATO_ID,
        code,
        seat,
        seatToken,
    });
    const { phase, inputRound, nonce } = state;
    const send = useCallback(
        (value: PhoneInput) => submit(inputRound, value),
        [submit, inputRound],
    );

    const inGame = state.players.some((player) => player.seat === seat);
    const isArtist = state.sketch?.artist === seat;
    const isMyTurn = phase === 'draw' || ((phase === 'title' || phase === 'vote') && !isArtist);
    useCue('turn', inGame && isMyTurn, nonce);

    // At the end, ask for the drawings that went by while this phone was not looking.
    const missing =
        phase === 'final' && inGame ? state.gallery.find(({ id }) => !album[id])?.id : undefined;
    useEffect(() => {
        if (missing !== undefined) send({ nonce, want: missing });
    }, [missing, nonce, send]);

    if (!inGame) return <LateJoinCard name={name} />;

    // The secret of the phase before may still be on its way out.
    const mine = secret?.nonce === nonce ? secret : null;
    const status = failing && (
        <p role="status" className="shrink-0 text-sm text-amber-300">
            Sin conexión. Lo seguimos intentando…
        </p>
    );

    if (phase === 'draw') {
        return (
            <PhoneStage className="gap-3 short:gap-2">
                <DrawPhone
                    key={nonce}
                    seat={seat}
                    state={state}
                    hand={mine?.kind === 'draw' ? mine.hand : null}
                    onSend={send}
                />
                {status}
                {controls}
            </PhoneStage>
        );
    }

    return (
        <PhoneStage className="gap-3 short:gap-2">
            {phase === 'final' ? (
                <FinalPhone seat={seat} state={state} album={album} />
            ) : phase === 'title' && !isArtist ? (
                <TitlePhone
                    key={nonce}
                    seat={seat}
                    state={state}
                    secret={mine?.kind === 'title' ? mine : null}
                    onSend={send}
                />
            ) : phase === 'vote' ? (
                <VotePhone key={nonce} seat={seat} state={state} secret={mine} onSend={send} />
            ) : (
                <Scroller>
                    {phase === 'title' ? (
                        <ArtistPhone state={state} secret={mine?.kind === 'artist' ? mine : null} />
                    ) : phase === 'reveal' ? (
                        <Reveal key={nonce} state={state} me={seat} />
                    ) : (
                        <BlankRound />
                    )}
                </Scroller>
            )}
            {status}
            {controls}
        </PhoneStage>
    );
}

/** The part that may outgrow the screen, so the buttons under it stay at thumb reach. */
function Scroller({ children }: { children: ReactNode }) {
    return (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-4 overflow-y-auto [justify-content:safe_center]">
            {children}
        </div>
    );
}

export function BlankRound() {
    return (
        <>
            <span aria-hidden="true" className="text-6xl">
                🫥
            </span>
            <p className="text-balance text-2xl font-extrabold text-white tv:text-5xl">
                Nadie ha dibujado nada
            </p>
            <p className="text-sm text-gray-400 tv:text-xl">Los museos ya no son lo que eran.</p>
        </>
    );
}

/** The artist can only watch, so they get the best seat: the titles as they come in. */
function ArtistPhone({
    state,
    secret,
}: {
    state: GarabatoState;
    secret: Extract<PhoneSecret, { kind: 'artist' }> | null;
}) {
    return (
        <>
            <SketchLabel state={state} />
            <ShownSketch state={state} className="w-[min(100%,34dvh)]" />
            {secret && (
                <p className="text-balance text-lg font-bold text-white">«{secret.phrase}»</p>
            )}
            <p className="text-sm text-gray-400">
                {secret && secret.titles.length > 0
                    ? 'Esto se están inventando. Tú, cara de póker:'
                    : 'Le están buscando título a tu obra. Tú, cara de póker.'}
            </p>
            {secret && secret.titles.length > 0 && (
                <ul className="flex w-full flex-col gap-2">
                    {secret.titles.map((title, index) => (
                        <li
                            key={index}
                            className="break-words rounded-xl bg-white/5 px-3 py-2 font-semibold text-white"
                        >
                            {title}
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}

function TitlePhone({
    seat,
    state,
    secret,
    onSend,
}: {
    seat: number;
    state: GarabatoState;
    secret: Extract<PhoneSecret, { kind: 'title' }> | null;
    onSend: (value: TitleInput) => void;
}) {
    const { nonce } = state;
    const [draft, setDraft] = useState('');
    const [sent, setSent] = useState<string | null>(null);
    const [changing, setChanging] = useState(false);
    const timeUp = useTimeUp(state.endsAt);

    const taken = secret?.taken ?? null;
    const isTaken = taken !== null && (sent === null || sent === taken);
    const title = sent ?? secret?.title ?? null;
    const isWriting = title === null || isTaken || changing;
    const ready = readTitle({ nonce, title: draft }, nonce);

    const give = useCallback(
        (value: string) => {
            setSent(value);
            setChanging(false);
            onSend({ nonce, title: value });
        },
        [nonce, onSend],
    );
    // Half a title is better than none.
    const lastWords = timeUp && isWriting && ready !== sent ? ready : null;
    useEffect(() => {
        if (lastWords !== null) give(lastWords);
    }, [lastWords, give]);

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (ready === null) return;
        feedback('lock');
        give(ready);
    };

    return (
        <Scroller>
            <SketchLabel state={state} />
            <ShownSketch state={state} className="w-[min(100%,40dvh)]" />
            {isWriting ? (
                <form onSubmit={onSubmit} className="flex w-full flex-col gap-3 short:gap-2">
                    <p
                        role="status"
                        className={ClassnameHelper.join(
                            'text-balance text-sm',
                            isTaken ? 'font-semibold text-amber-300' : 'text-gray-300',
                        )}
                    >
                        {isTaken
                            ? '¡Ese es el título de verdad! Disimula e invéntate otro.'
                            : 'Ponle un título que cuele como el de verdad.'}
                    </p>
                    <TextInput
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        maxLength={MAX_TITLE_LENGTH}
                        placeholder="Una croqueta en apuros"
                        aria-label="Tu título"
                        autoComplete="off"
                        enterKeyHint="send"
                    />
                    <Button
                        type="submit"
                        variant="accent"
                        accentClass={acc.solidButton}
                        fullWidth
                        isDisabled={ready === null || (isTaken && ready === taken)}
                    >
                        Colar este título
                    </Button>
                </form>
            ) : (
                <>
                    <p className="text-balance break-words text-xl font-extrabold text-white">
                        «{title}»
                    </p>
                    {!timeUp && (
                        <Button
                            variant="secondary"
                            size="md"
                            onPress={() => {
                                setDraft(title);
                                setChanging(true);
                            }}
                        >
                            Cambiarlo
                        </Button>
                    )}
                    <Waiting state={state} me={seat} />
                </>
            )}
        </Scroller>
    );
}

function VotePhone({
    seat,
    state,
    secret,
    onSend,
}: {
    seat: number;
    state: GarabatoState;
    secret: PhoneSecret | null;
    onSend: (value: VoteInput) => void;
}) {
    const { nonce, choices } = state;
    const isArtist = state.sketch?.artist === seat;
    // Until something is touched, what the host has: a reload must not lose a vote.
    const known = secret?.kind === 'vote' ? secret : null;
    const [touched, setTouched] = useState<Omit<VoteInput, 'nonce'> | null>(null);
    const [settled, setSettled] = useState<boolean | null>(null);
    const vote = touched ? touched.vote : (known?.vote ?? null);
    const like = touched ? touched.like : (known?.like ?? null);
    const cast = settled ?? (known !== null && known.vote !== null);
    const timeUp = useTimeUp(state.endsAt);

    /** The artist knows which one is real; everybody else, which one is theirs. */
    const own =
        secret?.kind === 'vote'
            ? secret.mine
            : secret?.kind === 'artist'
              ? (choices.find(({ text }) => text === secret.phrase)?.id ?? null)
              : null;

    const unsent = timeUp && !cast && !isArtist && (vote !== null || like !== null);
    useEffect(() => {
        if (!unsent) return;
        setSettled(true);
        onSend({ nonce, vote, like });
    }, [unsent, nonce, vote, like, onSend]);

    const heart = (id: number) => {
        const next = like === id ? null : id;
        setTouched({ vote, like: next });
        feedback('tap');
        // The artist has nothing else to say, and whoever has voted does not have to do it again.
        if (isArtist || cast) onSend({ nonce, vote, like: next });
    };

    return (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-3 short:gap-2">
            <SketchLabel state={state} />
            <ShownSketch state={state} className="w-[min(100%,24dvh)]" />
            <p className="shrink-0 text-sm text-gray-300">
                {isArtist
                    ? 'Mientras votan, dale un corazón al que más gracia te haga.'
                    : '¿Cuál es el de verdad? El corazón, para el más gracioso.'}
            </p>
            <ul className="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-y-auto">
                {choices.map(({ id, text }) => {
                    const isOwn = id === own;
                    const isChosen = vote === id;
                    return (
                        <li
                            key={id}
                            className={ClassnameHelper.join(
                                'flex shrink-0 items-stretch rounded-xl ring-1 ring-inset transition',
                                isChosen ? acc.highlight : 'bg-white/5 ring-white/15',
                            )}
                        >
                            <button
                                type="button"
                                aria-pressed={isChosen}
                                disabled={isArtist || isOwn || cast || secret === null}
                                onClick={() => {
                                    feedback('tap');
                                    setTouched({ vote: id, like });
                                }}
                                className={ClassnameHelper.join(
                                    'min-h-11 min-w-0 flex-1 break-words rounded-xl px-3 py-2 text-left font-semibold leading-snug',
                                    isOwn ? 'text-gray-400' : 'text-white',
                                    FOCUS_RING_LIGHT,
                                )}
                            >
                                {text}
                                {isOwn && (
                                    <span className="block text-xs font-normal">
                                        {isArtist ? 'El de verdad' : 'El tuyo'}
                                    </span>
                                )}
                            </button>
                            {!isOwn && (
                                <button
                                    type="button"
                                    aria-label={`Corazón para «${text}»`}
                                    aria-pressed={like === id}
                                    onClick={() => heart(id)}
                                    className={ClassnameHelper.join(
                                        'flex w-12 shrink-0 items-center justify-center rounded-xl text-2xl',
                                        like === id ? 'text-rose-400' : 'text-gray-500',
                                        FOCUS_RING_LIGHT,
                                    )}
                                >
                                    {like === id ? <BiSolidHeart /> : <BiHeart />}
                                </button>
                            )}
                        </li>
                    );
                })}
            </ul>
            {isArtist ? (
                <Waiting state={state} />
            ) : cast ? (
                <Button
                    variant="secondary"
                    fullWidth
                    className="shrink-0"
                    isDisabled={timeUp}
                    onPress={() => setSettled(false)}
                >
                    Votado. ¿Cambiar?
                </Button>
            ) : (
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    className="shrink-0"
                    isDisabled={vote === null}
                    onPress={() => {
                        feedback('lock');
                        setSettled(true);
                        onSend({ nonce, vote, like });
                    }}
                >
                    {vote === null ? 'Elige un título' : 'Votar este'}
                </Button>
            )}
        </div>
    );
}

type Tab = 'rank' | 'gallery';

const TABS = [
    { value: 'rank', label: 'Tu puesto' },
    { value: 'gallery', label: 'Galería' },
] as const;

function FinalPhone({
    seat,
    state,
    album,
}: {
    seat: number;
    state: GarabatoState;
    album: Readonly<Record<string, string>>;
}) {
    const [tab, setTab] = useState<Tab>('rank');
    const board = standings(state);
    const top = leadersOf(board);
    const score = state.scores[seat] ?? 0;
    const rank = score > 0 ? rankOf(board, seat) : 0;
    const won = rank === 1;
    useCue(won ? 'success' : 'fail', true, state.nonce);
    return (
        <>
            <div className="w-full shrink-0">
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
                <Scroller>
                    <RankCard
                        rank={rank}
                        fallbackEmoji={garabatoManifest.emoji}
                        accent={acc}
                        title={won && top.length > 1 ? '¡Empate en lo más alto!' : undefined}
                        caption={pointsLabel(score)}
                        hint={
                            won
                                ? 'Entre artista y mentiroso, lo tienes todo.'
                                : top.length === 0
                                  ? 'Nadie ha puntuado. Esto pide revancha.'
                                  : `Gana ${listNames(top.map((line) => line.name))} con ${pointsLabel(top[0].score)}.`
                        }
                    />
                    {state.favourite && (
                        <FavouriteTitle state={state} favourite={state.favourite} />
                    )}
                </Scroller>
            )}
        </>
    );
}
