'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button } from '@/platform/ui/Button';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PickPlayer } from '@/platform/ui/PickPlayer';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { Surface } from '@/platform/ui/Surface';
import { ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { SecretCard } from '../_shared/secret/SecretCard';
import { listNames } from '../_shared/text';
import { BLANK, type DawnMove, type PhoneInput } from './domain';
import { acc, cardLabel } from './look';
import { WEREWOLF_ID, werewolfManifest } from './manifest';
import {
    Cast,
    ChoiceList,
    Curiosities,
    News,
    NightProgress,
    OpenCards,
    Story,
    Tale,
    WinnerHero,
} from './parts';
import { ROLES } from './roles';
import { type Ghost, nameIn, type SeatSecret, type WerewolfState } from './views';

/** Hombres Lobo phone: join + name, then this player's card, votes and nights. */
export function WerewolfPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={WEREWOLF_ID} code={code}>
            {(session) => <WerewolfPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function WerewolfPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<WerewolfState>({ game: WEREWOLF_ID, code });
    // Every phone reads its own, all the time: one that only asked at night would stand out.
    const secret = usePrivateState<SeatSecret>({
        game: WEREWOLF_ID,
        code,
        round: state?.secretRound ?? 0,
        seat,
        seatToken,
        active: state !== null,
    });

    if (!state) return <LiveWaiting name={session.name} emoji={werewolfManifest.emoji} />;
    return <WerewolfPhoneView {...session} state={state} secret={secret} />;
}

interface PhoneProps {
    seat: number;
    state: WerewolfState;
    secret: SeatSecret;
    onSend: (value: PhoneInput) => void;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function WerewolfPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    controls,
}: Session & {
    state: WerewolfState;
    secret: SeatSecret | null;
    /** The host's buttons, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: WEREWOLF_ID,
        code,
        seat,
        seatToken,
    });
    const send = (value: PhoneInput) => submit(state.inputRound, value);
    const inGame = state.players.some((player) => player.seat === seat);
    const isAlive = state.alive.includes(seat);
    const { phase, nonce } = state;
    const isNews = phase === 'morning' || phase === 'verdict' || phase === 'shot';
    // The same sound at the same moment on every phone, whatever its card.
    useCue('turn', isAlive && (phase === 'night' || phase === 'dawn' || phase === 'vote'), nonce);
    useCue('boom', isNews && state.fallen.some((death) => death.seat === seat), nonce);

    if (!inGame) return <LateJoinCard name={name} />;

    return (
        <PhoneStage className="gap-4 short:gap-3">
            {phase === 'final' ? (
                <FinalPhone seat={seat} state={state} />
            ) : isNews ? (
                <News key={nonce} state={state} />
            ) : phase === 'hunter' ? (
                state.hunter === seat ? (
                    <HunterPhone key={nonce} state={state} onSend={send} />
                ) : (
                    <>
                        <span aria-hidden="true" className="text-6xl">
                            🏹
                        </span>
                        <Tale>{state.tale}</Tale>
                        <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
                    </>
                )
            ) : !secret ? (
                <Tale>Repartiendo las cartas…</Tale>
            ) : !isAlive ? (
                <GhostPhone state={state} ghost={secret.ghost} />
            ) : phase === 'vote' ? (
                <VotePhone key={nonce} seat={seat} state={state} onSend={send} />
            ) : phase === 'debate' ? (
                <DebatePhone key={nonce} seat={seat} state={state} secret={secret} onSend={send} />
            ) : phase === 'cards' ? (
                <CardsPhone key={nonce} seat={seat} state={state} secret={secret} onSend={send} />
            ) : secret.nonce !== nonce ? (
                // The public state got here first: what to do tonight is on its way.
                <Tale>{state.tale}</Tale>
            ) : phase === 'night' ? (
                <NightPhone key={nonce} seat={seat} state={state} secret={secret} onSend={send} />
            ) : (
                <DawnPhone key={nonce} seat={seat} state={state} secret={secret} onSend={send} />
            )}
            {failing && (
                <p role="status" className="text-sm text-amber-300">
                    Sin conexión. Lo seguimos intentando…
                </p>
            )}
            {controls}
        </PhoneStage>
    );
}

/* ------------------------------------------------------------------ the card */

/** Everything this player knows. Only ever drawn inside a `<SecretCard>`. */
function CardFace({ state, secret }: { state: WerewolfState; secret: SeatSecret }) {
    const { label, emoji, power, side } = ROLES[secret.role];
    const names = (seats: number[]) => listNames(seats.map((seat) => nameIn(state, seat)));
    const notes: string[] = [];
    if (secret.role === 'lobo') {
        notes.push(secret.pack.length > 0 ? `Tu manada: ${names(secret.pack)}` : 'Cazas a solas');
    }
    for (const { seat, role } of secret.seen) {
        notes.push(`${nameIn(state, seat)}: ${cardLabel(role)}`);
    }
    if (secret.potions) {
        const { life, death } = secret.potions;
        notes.push(
            life && death
                ? 'Te quedan las dos pociones'
                : life
                  ? 'Te queda la poción de salvar'
                  : death
                    ? 'Te queda la poción de envenenar'
                    : 'Ya no te quedan pociones',
        );
    }
    if (secret.lover !== null) notes.push(`💘 Tu suerte es la de ${nameIn(state, secret.lover)}`);
    return (
        <div className="flex flex-col items-center gap-1">
            <span aria-hidden="true" className="text-4xl">
                {emoji}
            </span>
            <p className="text-2xl font-extrabold text-white">{label}</p>
            <p className="text-xs font-semibold text-gray-300">
                {side === 'lobos' ? 'Vas con los lobos' : 'Vas con el pueblo'}
            </p>
            <p className="text-sm text-gray-300">{power}</p>
            {notes.map((note) => (
                <p key={note} className="text-sm font-semibold text-white">
                    {note}
                </p>
            ))}
        </div>
    );
}

function CardsPhone({ seat, state, secret, onSend }: PhoneProps) {
    const [seen, setSeen] = useState(false);
    const [sent, setSent] = useState(false);
    const ready = sent || state.done.includes(seat);
    return (
        <>
            <Tale>{state.tale}</Tale>
            <SecretCard accentClass={acc.highlight} onPeek={() => setSeen(true)}>
                <CardFace state={state} secret={secret} />
            </SecretCard>
            <Cast state={state} />
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                fullWidth
                isDisabled={ready || !seen}
                onPress={() => {
                    setSent(true);
                    feedback('lock');
                    onSend({ nonce: state.nonce, ready: true });
                }}
            >
                {ready
                    ? `Listos ${Math.max(state.done.length, 1)} de ${state.alive.length}`
                    : seen
                      ? 'Ya sé quién soy'
                      : 'Mira tu carta'}
            </Button>
        </>
    );
}

/* ------------------------------------------------------------------ the night */

/** The list shrinks and scrolls by itself, so the button under it is always at hand. */
const Shrinking = ({ children }: { children: ReactNode }) => (
    <div className="-mx-1 min-h-32 self-stretch overflow-y-auto p-1">{children}</div>
);

const alivePlayers = (state: WerewolfState) =>
    state.players.filter(({ seat }) => state.alive.includes(seat));

/**
 * Wolves, seer, Cupid and everybody else get the same screen: a sentence, the list of names and a
 * button. What changes is the sentence.
 */
function NightPhone({ seat, state, secret, onSend }: PhoneProps) {
    const [draft, setDraft] = useState<number[] | null>(null);
    const [lock, setLock] = useState<boolean | null>(null);
    const [choosingSecond, setChoosingSecond] = useState(false);
    const picks = draft ?? secret.mine;
    const locked = lock ?? secret.done;
    const { task } = secret;
    const isCouple = task === 'couple';
    const name = (other: number) => nameIn(state, other);

    const send = (next: number[], nextLocked: boolean) => {
        setDraft(next);
        setLock(nextLocked);
        onSend({ nonce: state.nonce, picks: next, locked: nextLocked });
    };
    const pick = (target: number) =>
        send(isCouple && choosingSecond ? [picks[0], target] : [target], false);

    const packAlive = secret.pack.filter((other) => state.alive.includes(other));
    const votes = [
        ...Object.values(secret.packVotes),
        ...(picks[0] === undefined ? [] : [picks[0]]),
    ];
    const isSplit = task === 'attack' && new Set(votes).size > 1;

    const title =
        task === 'attack'
            ? '¿A por quién vais?'
            : task === 'look'
              ? '¿De quién quieres ver la carta?'
              : isCouple
                ? choosingSecond
                    ? `¿Con quién unes a ${name(picks[0])}?`
                    : '¿A quién quieres unir?'
                : state.question;
    const help =
        task === 'attack'
            ? packAlive.length === 0
                ? 'Esta noche cazas a solas.'
                : isSplit
                  ? 'No os ponéis de acuerdo. Si seguís así, decide la luna.'
                  : 'Tenéis que señalar todos a la misma persona.'
            : task === 'look'
              ? 'La verás antes del alba.'
              : isCouple
                ? 'Puedes ser una de las dos. Si cae una, cae la otra.'
                : secret.role === 'lobo'
                  ? secret.pack.length > 0
                      ? `Hoy no se ataca. Tu manada: ${listNames(secret.pack.map(name))}.`
                      : 'Hoy no se ataca. Y no hay más lobos que tú.'
                  : 'Todos contestan algo a la vez: así no se nota quién tiene poderes.';

    const needsSecond = isCouple && !choosingSecond;
    const canConfirm = needsSecond ? picks.length > 0 : picks.length === (isCouple ? 2 : 1);

    return (
        <>
            <div className="flex w-full shrink-0 items-center justify-between gap-3">
                <Eyebrow>Tu carta: {ROLES[secret.role].label}</Eyebrow>
                <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
            </div>
            <div className="flex shrink-0 flex-col gap-1">
                <h2 className="text-balance text-xl font-extrabold text-white">{title}</h2>
                <p className="text-sm text-gray-400">{help}</p>
                {task === 'attack' &&
                    packAlive.map((other) => (
                        <p key={other} className="text-sm font-semibold text-gray-200">
                            {name(other)}{' '}
                            {secret.packVotes[other] === undefined
                                ? 'se lo está pensando'
                                : `señala a ${name(secret.packVotes[other])}`}
                        </p>
                    ))}
            </div>
            <Shrinking>
                <PickPlayer
                    key={choosingSecond ? 'second' : 'first'}
                    players={alivePlayers(state)}
                    value={(choosingSecond ? picks[1] : picks[0]) ?? null}
                    onChange={pick}
                    disabledSeats={
                        task === 'attack'
                            ? [seat, ...secret.pack]
                            : task === 'look'
                              ? [seat]
                              : choosingSecond
                                ? [picks[0]]
                                : []
                    }
                    isDisabled={locked}
                    accentClass={acc.solidButton}
                    aria-label={title}
                />
            </Shrinking>
            <Button
                variant={locked ? 'secondary' : 'accent'}
                accentClass={acc.solidButton}
                fullWidth
                className="shrink-0"
                isDisabled={!locked && !canConfirm}
                onPress={() => {
                    feedback(locked ? 'tap' : 'lock');
                    if (locked) {
                        setChoosingSecond(false);
                        send(isCouple ? picks.slice(0, 1) : picks, false);
                    } else if (needsSecond) {
                        setChoosingSecond(true);
                        send(picks.slice(0, 1), false);
                    } else {
                        send(picks, true);
                    }
                }}
            >
                {locked
                    ? 'Cambiar'
                    : !canConfirm
                      ? 'Elige a alguien'
                      : needsSecond
                        ? 'Elegir a la otra persona'
                        : 'Confirmar'}
            </Button>
            <NightProgress state={state} />
        </>
    );
}

type DawnOption = 'a' | 'b' | 'save' | 'poison';

/** What the night has brought to this phone, and one last choice for everybody. */
function DawnPhone({ seat, state, secret, onSend }: PhoneProps) {
    const [option, setOption] = useState<DawnOption | null>(null);
    const [target, setTarget] = useState<number | null>(null);
    const [sent, setSent] = useState(false);
    const { prey, potions } = secret;
    const isWitch = secret.task === 'potion';

    const notes: string[] = [];
    if (state.day === 1 && secret.lover !== null) {
        notes.push(
            `💘 Cupido te ha unido a ${nameIn(state, secret.lover)}. Si cae una persona, cae la otra. Si sois de bandos distintos, ganáis quedándoos a solas.`,
        );
    }
    const vision = secret.seen.find(({ night }) => night === state.day);
    if (vision)
        notes.push(`${nameIn(state, vision.seat)} tiene esta carta: ${cardLabel(vision.role)}`);
    if (secret.role === 'lobo' && prey !== null)
        notes.push(`🐺 Vais a por ${nameIn(state, prey)}.`);
    if (isWitch) {
        notes.push(
            prey === null
                ? '🧪 No hay nadie a quien salvar esta noche.'
                : prey === seat
                  ? '🧪 Los lobos vienen a por ti.'
                  : `🧪 Los lobos van a por ${nameIn(state, prey)}.`,
        );
    }
    if (notes.length === 0) notes.push('😴 Duermes como un tronco. De momento.');

    const header = (
        <>
            <div className="flex w-full shrink-0 items-center justify-between gap-3">
                <Eyebrow>Tu carta: {ROLES[secret.role].label}</Eyebrow>
                <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
            </div>
            <Surface tone="inset" radius="2xl" className="flex w-full flex-col gap-1 px-4 py-3">
                {notes.map((note) => (
                    <p key={note} className="text-balance font-semibold text-white">
                        {note}
                    </p>
                ))}
            </Surface>
        </>
    );

    if (sent || secret.done) {
        return (
            <>
                {header}
                <Tale>Hecho. Ya casi amanece.</Tale>
                <NightProgress state={state} />
            </>
        );
    }

    const options: { value: DawnOption; label: string }[] = isWitch
        ? [
              ...(potions?.life && prey !== null
                  ? [
                        {
                            value: 'save' as const,
                            label: prey === seat ? 'Salvarme' : `Salvar a ${nameIn(state, prey)}`,
                        },
                    ]
                  : []),
              ...(potions?.death
                  ? [{ value: 'poison' as const, label: 'Envenenar a alguien' }]
                  : []),
              { value: 'a', label: 'No hacer nada' },
          ]
        : [
              { value: 'a', label: state.either.a },
              { value: 'b', label: state.either.b },
          ];
    const move: DawnMove | null =
        option === null
            ? null
            : option === 'poison'
              ? target === null
                  ? null
                  : { kind: 'poison', target }
              : { kind: option };
    const title =
        option === 'poison'
            ? '¿Quién no va a despertar?'
            : isWitch
              ? 'Una poción por noche, como mucho'
              : state.either.text;

    return (
        <>
            {header}
            <h2 className="text-balance text-xl font-extrabold text-white">{title}</h2>
            {option === 'poison' ? (
                <Shrinking>
                    <PickPlayer
                        players={alivePlayers(state)}
                        value={target}
                        onChange={setTarget}
                        disabledSeats={[seat]}
                        accentClass={acc.solidButton}
                        aria-label={title}
                    />
                </Shrinking>
            ) : (
                <ChoiceList
                    options={options}
                    value={option}
                    onChange={setOption}
                    aria-label={title}
                />
            )}
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                fullWidth
                className="shrink-0"
                isDisabled={!move}
                onPress={() => {
                    if (!move) return;
                    setSent(true);
                    feedback('lock');
                    onSend({ nonce: state.nonce, move });
                }}
            >
                {move ? 'Confirmar' : option === 'poison' ? 'Elige a alguien' : 'Elige una opción'}
            </Button>
            {option === 'poison' && (
                <Button
                    variant="secondary"
                    size="md"
                    className="shrink-0"
                    onPress={() => {
                        setOption(null);
                        setTarget(null);
                    }}
                >
                    Mejor no
                </Button>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ the day */

function DebatePhone({ seat, state, secret, onSend }: PhoneProps) {
    const [wants, setWants] = useState<boolean | null>(null);
    const asked = wants ?? state.done.includes(seat);
    const needed = Math.floor(state.alive.length / 2) + 1;
    return (
        <>
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
                <p className="text-lg font-bold text-white">{state.tale}</p>
                <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
            </div>
            <Curiosities state={state} />
            <SecretCard accentClass={acc.highlight} hint="Mantén pulsado para ver lo que sabes">
                <CardFace state={state} secret={secret} />
            </SecretCard>
            <Button
                variant={asked ? 'secondary' : 'accent'}
                accentClass={acc.solidButton}
                fullWidth
                className="shrink-0"
                onPress={() => {
                    setWants(!asked);
                    feedback(asked ? 'tap' : 'lock');
                    onSend({ nonce: state.nonce, ready: !asked });
                }}
            >
                {asked ? 'Mejor seguimos hablando' : 'Quiero votar ya'}
            </Button>
            <p role="status" className="text-sm text-gray-400">
                {state.done.length} de {needed} para votar
            </p>
        </>
    );
}

function VotePhone({ seat, state, onSend }: Omit<PhoneProps, 'secret'>) {
    const [pick, setPick] = useState<number | null>(null);
    const [phase, setPhase] = useState<'choosing' | 'sent' | null>(null);
    const [vote, setVote] = useState<number | null>(null);
    // After a reload this phone has forgotten the vote, but the room has not.
    const sent = phase === null ? state.done.includes(seat) : phase === 'sent';
    const cast = (next: number) => {
        setVote(next);
        setPhase('sent');
        feedback('lock');
        onSend({ nonce: state.nonce, vote: next });
    };
    const players = alivePlayers(state);

    if (sent) {
        return (
            <>
                <Tale>
                    {vote === null
                        ? 'Ya has votado'
                        : vote === BLANK
                          ? 'Has votado en blanco'
                          : `Has votado a ${nameIn(state, vote)}`}
                </Tale>
                <PlayerChips
                    me={seat}
                    accentChip={acc.chip}
                    players={players.map((player) => ({
                        ...player,
                        status:
                            player.seat === seat || state.done.includes(player.seat)
                                ? 'ready'
                                : 'waiting',
                    }))}
                />
                <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
                <Button variant="secondary" onPress={() => setPhase('choosing')}>
                    Cambiar mi voto
                </Button>
            </>
        );
    }

    const eligible = state.candidates ?? state.alive;
    return (
        <>
            <div className="flex shrink-0 flex-col items-center gap-2">
                <h2 className="text-balance text-xl font-extrabold text-white">{state.tale}</h2>
                <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
            </div>
            <Shrinking>
                <PickPlayer
                    players={players.filter((player) => eligible.includes(player.seat))}
                    value={pick}
                    onChange={setPick}
                    disabledSeats={[seat]}
                    accentClass={acc.solidButton}
                    aria-label="A quién votas"
                />
            </Shrinking>
            <div className="flex w-full shrink-0 flex-col gap-2">
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    isDisabled={pick === null}
                    onPress={() => pick !== null && cast(pick)}
                >
                    {pick === null ? 'Elige a alguien' : `Votar a ${nameIn(state, pick)}`}
                </Button>
                <Button variant="secondary" fullWidth onPress={() => cast(BLANK)}>
                    Votar en blanco
                </Button>
            </div>
        </>
    );
}

function HunterPhone({ state, onSend }: Pick<PhoneProps, 'state' | 'onSend'>) {
    const [pick, setPick] = useState<number | null>(null);
    const [sent, setSent] = useState(false);
    const shoot = (vote: number) => {
        setSent(true);
        feedback('lock');
        onSend({ nonce: state.nonce, vote });
    };
    if (sent) return <Tale>Hecho. Que se entere todo el pueblo.</Tale>;
    return (
        <>
            <div className="flex shrink-0 flex-col items-center gap-2">
                <h2 className="text-balance text-xl font-extrabold text-white">
                    🏹 Has caído, pero te queda un disparo
                </h2>
                <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
            </div>
            <Shrinking>
                <PickPlayer
                    players={alivePlayers(state)}
                    value={pick}
                    onChange={setPick}
                    accentClass={acc.solidButton}
                    aria-label="A quién te llevas"
                />
            </Shrinking>
            <div className="flex w-full shrink-0 flex-col gap-2">
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    isDisabled={pick === null}
                    onPress={() => pick !== null && shoot(pick)}
                >
                    {pick === null ? 'Elige a alguien' : `Llevarme a ${nameIn(state, pick)}`}
                </Button>
                <Button variant="secondary" fullWidth onPress={() => shoot(BLANK)}>
                    No disparar
                </Button>
            </div>
        </>
    );
}

/* ------------------------------------------------------------------ out of the game */

/** Whoever is out watches the match with the cards face up, and with nothing to press. */
function GhostPhone({ state, ghost }: { state: WerewolfState; ghost: Ghost | null }) {
    return (
        <>
            <span aria-hidden="true" className="text-5xl short:text-4xl">
                👻
            </span>
            <Tale>{state.tale}</Tale>
            <Countdown endsAt={state.endsAt} totalMs={state.limitMs} />
            {ghost && (
                <Surface tone="inset" radius="2xl" className="flex w-full flex-col gap-3 px-4 py-3">
                    <Eyebrow>Lo ves todo. No sueltes prenda</Eyebrow>
                    <OpenCards state={state} roles={ghost.roles} />
                    {ghost.lovers.length > 0 && (
                        <p className="text-left text-sm text-gray-200">
                            💘 {listNames(ghost.lovers.map((seat) => nameIn(state, seat)))}
                        </p>
                    )}
                    {ghost.moves.length > 0 && (
                        <ul aria-live="polite" className="flex flex-col gap-1 text-left">
                            {ghost.moves.map((move) => (
                                <li key={move} className="text-sm font-semibold text-white">
                                    {move}
                                </li>
                            ))}
                        </ul>
                    )}
                </Surface>
            )}
        </>
    );
}

function FinalPhone({ seat, state }: { seat: number; state: WerewolfState }) {
    const won = state.winners.includes(seat);
    useCue(won ? 'success' : 'fail', true, state.nonce);
    return (
        <>
            {won && <ConfettiBurst colors={acc.confetti} intensity="final" />}
            <WinnerHero state={state} />
            <p className="shrink-0 text-lg font-bold text-white">
                {won ? 'Y tú con ellos. ¡Has ganado!' : 'Esta vez te ha tocado perder.'}
            </p>
            <Story state={state} me={seat} />
        </>
    );
}
