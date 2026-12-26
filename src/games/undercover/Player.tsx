'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PickPlayer } from '@/platform/ui/PickPlayer';
import { TextInput } from '@/platform/ui/TextInput';
import { FormEvent, ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { SecretCard } from '../_shared/secret/SecretCard';
import { ImpostorState, MAX_WORD_LENGTH, PhoneInput, SeatSecret } from './domain';
import { acc, infiltratorsLabel, missingLabel } from './look';
import { UNDERCOVER_ID, undercoverManifest } from './manifest';
import {
    Ballot,
    candidateNames,
    Ending,
    missingNames,
    nameOf,
    Reveal,
    Verdict,
    WhoIsWho,
    Words,
} from './parts';

/** Impostor phone: join + name, then this player's live view of the hand. */
export function UndercoverPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={UNDERCOVER_ID} code={code}>
            {(session) => <ImpostorPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function ImpostorPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<ImpostorState>({ game: UNDERCOVER_ID, code });
    const secret = usePrivateState<SeatSecret>({
        game: UNDERCOVER_ID,
        code,
        round: state?.channel ?? 0,
        seat,
        seatToken,
        active: !!state && state.players.some((player) => player.seat === seat),
    });

    if (!state) return <LiveWaiting name={session.name} emoji={undercoverManifest.emoji} />;
    return <ImpostorPhoneView {...session} state={state} secret={secret} />;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function ImpostorPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    controls,
}: Session & {
    state: ImpostorState;
    secret: SeatSecret | null;
    /** The host's buttons, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: UNDERCOVER_ID,
        code,
        seat,
        seatToken,
    });
    const send = (value: PhoneInput) => submit(state.channel, value);

    const inGame = state.players.some((player) => player.seat === seat);
    const isOut = state.out.some((player) => player.seat === seat);
    const speaks = state.phase === 'describe' && state.order[state.turn] === seat;
    const votes = state.phase === 'vote' && inGame && !isOut;
    const guesses = state.phase === 'guess' && state.accused === seat;
    useCue('turn', speaks || votes || guesses, state.nonce);
    useCue(
        state.ending?.gained[seat] ? 'success' : 'fail',
        inGame && state.phase === 'end',
        state.deal,
    );

    if (!inGame) return <LateJoinCard name={name} />;

    // The secret of the previous hand may still be on its way out: never show a stale word.
    const current = secret?.deal === state.deal ? secret : null;

    const screen = () => {
        switch (state.phase) {
            case 'reveal':
                return <Reveal key={state.nonce} state={state} me={seat} />;
            case 'guess':
                return guesses ? (
                    <LastGuess key={state.nonce} nonce={state.nonce} onSend={send} />
                ) : (
                    <Reveal key={state.nonce} state={state} me={seat} />
                );
            case 'verdict':
                return <Verdict state={state} />;
            case 'end':
                return <Ending state={state} me={seat} />;
            case 'vote':
                if (isOut) return <Spectator seat={seat} state={state} secret={current} />;
                return <Vote key={state.nonce} seat={seat} state={state} onSend={send} />;
            case 'deal':
            case 'describe':
                if (isOut) return <Spectator seat={seat} state={state} secret={current} />;
                // One component for both, so the card is not pulled from under a finger on it.
                return (
                    <MyWord
                        key={state.deal}
                        seat={seat}
                        state={state}
                        secret={current}
                        onSend={send}
                    />
                );
        }
    };

    return (
        <PhoneStage className="gap-4 short:gap-3">
            {screen()}
            {failing && (
                <p role="status" className="text-sm text-amber-300">
                    Sin conexión. Lo seguimos intentando…
                </p>
            )}
            {controls}
        </PhoneStage>
    );
}

const Title = ({ children }: { children: string }) => (
    <h2 className="max-w-full text-balance break-words text-2xl font-extrabold text-white">
        {children}
    </h2>
);

/** This player's card, and what to do with it: look at it, wait for their turn, say it. */
function MyWord({
    seat,
    state,
    secret,
    onSend,
}: {
    seat: number;
    state: ImpostorState;
    secret: SeatSecret | null;
    onSend: (value: PhoneInput) => void;
}) {
    const [doneAt, setDoneAt] = useState<string | null>(null);
    const [peeked, setPeeked] = useState(false);
    const isDeal = state.phase === 'deal';
    const ahead = state.order.indexOf(seat) - state.turn;
    const myTurn = !isDeal && ahead === 0;
    const ready = peeked || state.ready.includes(seat);

    const peek = () => {
        setPeeked(true);
        if (isDeal) onSend({ nonce: state.nonce, seen: true });
    };
    const done = () => {
        setDoneAt(state.nonce);
        feedback('lock');
        onSend({ nonce: state.nonce, done: true });
    };

    const eyebrow = isDeal ? infiltratorsLabel(state.infiltrators) : `Ronda ${state.round}`;
    const title = isDeal
        ? ready
            ? 'Palabra vista'
            : 'Mira tu palabra'
        : myTurn
          ? 'Te toca hablar'
          : `Habla ${nameOf(state, state.order[state.turn])}`;
    const footer = isDeal
        ? ready
            ? missingLabel(missingNames(state, seat))
            : 'Que no la vea nadie. Puede que seas impostor: la carta no te lo dirá.'
        : myTurn
          ? 'Describe tu palabra en alto con UNA sola palabra.'
          : ahead === 1
            ? 'Después vas tú. Ve pensando.'
            : ahead > 1
              ? `Te faltan ${ahead} turnos. Escucha bien.`
              : 'Tú ya has hablado. Ahora, a sospechar.';

    return (
        <>
            <div className="flex w-full flex-col gap-1">
                <Eyebrow className={acc.text}>{eyebrow}</Eyebrow>
                <Title>{title}</Title>
            </div>
            {secret ? (
                <SecretCard
                    accentClass={acc.highlight}
                    hint="Mantén pulsado para ver tu palabra"
                    onPeek={peek}
                >
                    <Eyebrow>{secret.word === null ? 'Eres Mr. White' : 'Tu palabra'}</Eyebrow>
                    <p className="mt-1 max-w-full break-words text-3xl font-extrabold text-white">
                        {secret.word ?? 'No tienes palabra'}
                    </p>
                    {secret.word === null && (
                        <p className="mt-1 text-sm text-gray-300">
                            Escucha, disimula y di algo que cuele.
                        </p>
                    )}
                </SecretCard>
            ) : (
                <p className="text-sm text-gray-300">Barajando…</p>
            )}
            <p className="text-balance text-sm text-gray-300">{footer}</p>
            {myTurn && (
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    className="shrink-0"
                    isDisabled={doneAt === state.nonce}
                    onPress={done}
                >
                    {doneAt === state.nonce ? 'Pasando el turno…' : 'Ya está'}
                </Button>
            )}
        </>
    );
}

function Vote({
    seat,
    state,
    onSend,
}: {
    seat: number;
    state: ImpostorState;
    onSend: (value: PhoneInput) => void;
}) {
    const [choice, setChoice] = useState<number | null>(state.votes[seat] ?? null);
    const voted = choice !== null || state.ready.includes(seat);
    const missing = missingNames(state, seat);

    const pick = (vote: number) => {
        setChoice(vote);
        feedback('lock');
        onSend({ nonce: state.nonce, vote });
    };

    return (
        <>
            <div className="flex w-full flex-col gap-1">
                <Eyebrow className={acc.text}>
                    {state.runoff ? 'Empate: se vota otra vez' : `Ronda ${state.round} · A votar`}
                </Eyebrow>
                <Title>¿A quién echas?</Title>
            </div>
            <PickPlayer
                players={state.players.filter(
                    (player) => player.seat !== seat && state.candidates.includes(player.seat),
                )}
                value={choice}
                onChange={pick}
                accentClass={acc.solidButton}
                aria-label="A quién echas"
            />
            {state.openVote && <Ballot state={state} me={seat} />}
            <p className="text-balance text-sm text-gray-400">
                {!voted
                    ? state.openVote
                        ? 'Ojo: se ve a quién votas.'
                        : 'Nadie verá a quién votas.'
                    : missing.length > 0
                      ? `${missingLabel(missing)}. Aún puedes cambiar tu voto.`
                      : 'Contando votos…'}
            </p>
        </>
    );
}

/** Out, but with the best seat in the house: they know everything and can say nothing. */
function Spectator({
    seat,
    state,
    secret,
}: {
    seat: number;
    state: ImpostorState;
    secret: SeatSecret | null;
}) {
    const now =
        state.phase === 'vote'
            ? state.runoff
                ? `Desempatan entre ${candidateNames(state)}`
                : `Votando. ${missingLabel(missingNames(state))}`
            : `Habla ${nameOf(state, state.order[state.turn])}`;
    return (
        <>
            <div className="flex w-full flex-col gap-1">
                <Eyebrow className={acc.text}>Estás fuera, pero lo sabes todo</Eyebrow>
                <Title>{now}</Title>
            </div>
            {secret?.truth ? (
                <>
                    <Words truth={secret.truth} />
                    <WhoIsWho state={state} roles={secret.truth.roles} me={seat} />
                </>
            ) : (
                <p className="text-sm text-gray-300">Levantando las cartas…</p>
            )}
            <p className="text-sm text-gray-400">Ni una pista, ni una ceja levantada. 🤐</p>
        </>
    );
}

function LastGuess({ nonce, onSend }: { nonce: string; onSend: (value: PhoneInput) => void }) {
    const [draft, setDraft] = useState('');
    const [sent, setSent] = useState(false);
    const guess = draft.trim();

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!guess || sent) return;
        setSent(true);
        feedback('lock');
        onSend({ nonce, guess });
    };

    return (
        <>
            <div className="flex w-full flex-col gap-1">
                <Eyebrow className={acc.text}>Te han pillado, Mr. White 👻</Eyebrow>
                <Title>Te queda una bala</Title>
            </div>
            <p className="text-balance text-sm text-gray-300">
                ¿Qué palabra tienen los civiles? Si la aciertas, ganas tú.
            </p>
            <form onSubmit={submit} className="flex w-full flex-col gap-3">
                <TextInput
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={MAX_WORD_LENGTH}
                    placeholder="La palabra"
                    aria-label="La palabra de los civiles"
                    autoComplete="off"
                    enterKeyHint="send"
                    disabled={sent}
                />
                <Button
                    type="submit"
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    isDisabled={!guess || sent}
                >
                    {sent ? 'Disparando…' : 'Me la juego'}
                </Button>
            </form>
        </>
    );
}
