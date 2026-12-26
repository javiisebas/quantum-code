'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PickPlayer } from '@/platform/ui/PickPlayer';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { RankCard } from '@/platform/ui/Podium';
import { Segmented } from '@/platform/ui/Segmented';
import { ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { SecretCard } from '../_shared/secret/SecretCard';
import { listNames, pointsLabel } from '../_shared/text';
import { QUESTIONS } from './content';
import { leadersOf, PhoneInput, rankOf, Secret, SpyfallState, standings } from './domain';
import { acc, nameOf } from './look';
import { SPYFALL_ID, spyfallManifest } from './manifest';
import {
    Answered,
    Clock,
    jurorSeats,
    juryRule,
    PickPlace,
    PlaceNotes,
    Reveal,
    TalkLine,
} from './parts';
import { useCrossedOut } from './use-crossed-out';

/** Spyfall phone: join + name, then this player's card, notes and votes. */
export function SpyfallPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={SPYFALL_ID} code={code}>
            {(session) => <SpyfallPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function SpyfallPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<SpyfallState>({ game: SPYFALL_ID, code });
    // The card comes over this seat's private channel, never in the public state.
    const secret = usePrivateState<Secret>({
        game: SPYFALL_ID,
        code,
        round: state?.channel ?? 0,
        seat,
        seatToken,
        active: !!state && state.phase !== 'final',
    });

    if (!state) return <LiveWaiting name={session.name} emoji={spyfallManifest.emoji} />;
    return <SpyfallPhoneView {...session} state={state} secret={secret} />;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function SpyfallPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    controls,
}: Session & {
    state: SpyfallState;
    secret: Secret | null;
    /** The host's buttons, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { phase, accusation } = state;
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: SPYFALL_ID,
        code,
        seat,
        seatToken,
    });

    const inGame = state.players.some((player) => player.seat === seat);
    // Only for what everybody already knows is this player's to do: a sound at any other moment
    // would point at somebody.
    const isMyTurn =
        inGame &&
        ((phase === 'talk' && state.asker === seat && state.spent.length === 0) ||
            (phase === 'accuse' && accusation?.accuser !== seat) ||
            phase === 'vote');
    useCue('turn', isMyTurn, state.nonce);

    if (!inGame) return <LateJoinCard name={name} />;
    if (phase === 'final') return <FinalPhone seat={seat} state={state} controls={controls} />;

    return (
        <PhoneStage className="gap-3 short:gap-3">
            <HandPhone
                key={state.hand}
                seat={seat}
                state={state}
                // The card of the hand before may still be on its way out.
                secret={secret?.hand === state.hand ? secret : null}
                onSend={(value) => submit(state.channel, value)}
            />
            {failing && (
                <p role="status" className="text-sm text-amber-300">
                    Sin conexión. Lo seguimos intentando…
                </p>
            )}
            {controls}
        </PhoneStage>
    );
}

type Tab = 'card' | 'places';

interface PhoneProps {
    seat: number;
    state: SpyfallState;
    onSend: (value: PhoneInput) => void;
}

function HandPhone({ secret, ...props }: PhoneProps & { secret: Secret | null }) {
    const { seat, state } = props;
    const [crossed, toggleCrossed] = useCrossedOut(state.hand);
    const [tab, setTab] = useState<Tab>('card');
    // Every answer belongs to one step of the hand: the `key` forgets it when the step is over.
    switch (state.phase) {
        case 'cards':
            return <CardsPhone {...props} secret={secret} />;
        case 'talk':
            return (
                <TalkPhone
                    key={state.nonce}
                    {...props}
                    secret={secret}
                    crossed={crossed}
                    onToggle={toggleCrossed}
                    tab={tab}
                    onTab={setTab}
                />
            );
        case 'accuse':
            return <JuryPhone key={state.nonce} {...props} />;
        case 'vote':
            return <VotePhone key={state.nonce} {...props} />;
        case 'guess':
            return <GuessPhone key={state.nonce} {...props} crossed={crossed} />;
        case 'reveal':
            return <Reveal state={state} me={seat} />;
        case 'final':
            return null;
    }
}

/**
 * The round starts when everybody says they have read their card. Looking at it is not enough: the
 * last one to look would have it snatched away by the start.
 */
function CardsPhone({ seat, state, secret, onSend }: PhoneProps & { secret: Secret | null }) {
    const [peeked, setPeeked] = useState(false);
    const [sent, setSent] = useState(false);
    const isReady = sent || state.ready.includes(seat);
    return (
        <>
            <p className="text-balance text-xl font-extrabold text-white">
                Mira tu carta y pon cara de póker
            </p>
            <MyCard state={state} secret={secret} onPeek={() => setPeeked(true)} />
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                fullWidth
                className="shrink-0"
                isDisabled={!peeked || isReady}
                onPress={() => {
                    setSent(true);
                    feedback('lock');
                    onSend({ nonce: state.nonce, kind: 'ready' });
                }}
            >
                {isReady ? 'Esperando al resto' : peeked ? 'Ya la he visto' : 'Primero, tu carta'}
            </Button>
            <Answered
                // This phone knows it is ready before the host does.
                state={isReady ? { ...state, ready: [...state.ready, seat] } : state}
                me={seat}
            />
        </>
    );
}

/** Two lines for either role, so that the card is as tall for the spy as for the rest. */
function MyCard({
    state,
    secret,
    onPeek,
}: {
    state: SpyfallState;
    secret: Secret | null;
    onPeek?: () => void;
}) {
    if (!secret) return <p className="text-sm text-gray-300">Repartiendo…</p>;
    const [title, detail] = secret.spy
        ? [
              'Eres el espía',
              state.spyCount > 1
                  ? 'Averigua dónde estáis. Hay otro espía, pero no sabes quién.'
                  : 'Averigua dónde estáis sin que se note que no lo sabes.',
          ]
        : [secret.place, `Tu papel: ${secret.role}`];
    return (
        <SecretCard key={state.hand} accentClass={acc.highlight} onPeek={onPeek}>
            <p className="break-words text-2xl font-extrabold leading-tight text-white short:text-xl">
                {title}
            </p>
            <p className="mt-1 text-balance text-sm leading-tight text-gray-200">{detail}</p>
        </SecretCard>
    );
}

const randomQuestion = (except?: string): string => {
    const others = QUESTIONS.filter((question) => question !== except);
    return others[Math.floor(Math.random() * others.length)];
};

/** Something to ask when nothing comes to mind. Whoever starts finds it already open. */
function Icebreaker({ isOpen }: { isOpen: boolean }) {
    const [question, setQuestion] = useState<string | null>(() =>
        isOpen ? randomQuestion() : null,
    );
    return (
        <div className="flex w-full shrink-0 flex-col items-center gap-2">
            {question && (
                <p aria-live="polite" className="text-balance font-semibold text-white">
                    «{question}»
                </p>
            )}
            <Button
                variant="secondary"
                size="md"
                onPress={() => setQuestion(randomQuestion(question ?? undefined))}
            >
                {question ? 'Otra pregunta' : 'Dame una pregunta'}
            </Button>
        </div>
    );
}

const TABS: { value: Tab; label: string }[] = [
    { value: 'card', label: 'Mi carta' },
    { value: 'places', label: 'Lugares' },
];

function TalkPhone({
    seat,
    state,
    secret,
    crossed,
    onToggle,
    tab,
    onTab,
    onSend,
}: PhoneProps & {
    secret: Secret | null;
    crossed: string[];
    onToggle: (place: string) => void;
    tab: Tab;
    onTab: (tab: Tab) => void;
}) {
    const [panel, setPanel] = useState<'accuse' | 'stop' | null>(null);
    const hasAccused = state.spent.includes(seat);
    const close = () => setPanel(null);

    if (panel === 'accuse') {
        return (
            <AccusePanel
                seat={seat}
                state={state}
                onBack={close}
                onAccuse={(accused) =>
                    onSend({ nonce: state.nonce, kind: 'accuse', seat: accused })
                }
            />
        );
    }
    if (panel === 'stop' && secret) {
        return (
            <StopPanel
                isSpy={secret.spy}
                onBack={close}
                onStop={() => onSend({ nonce: state.nonce, kind: 'stop' })}
            />
        );
    }
    return (
        <>
            <div className="flex w-full shrink-0 items-center justify-center gap-3">
                <Clock state={state} />
                <p className="min-w-0 text-balance text-sm font-semibold text-gray-200">
                    <TalkLine state={state} me={seat} />
                </p>
            </div>
            <Segmented
                options={TABS}
                value={tab}
                onChange={onTab}
                accentClass={acc.solidButton}
                aria-label="Qué quieres ver"
            />
            {tab === 'card' ? (
                <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-3 overflow-y-auto p-1">
                    <MyCard state={state} secret={secret} />
                    <Icebreaker isOpen={state.asker === seat && !state.acquittal} />
                </div>
            ) : (
                <>
                    <PlaceNotes places={state.pool} crossed={crossed} onToggle={onToggle} />
                    <p className="shrink-0 text-xs text-gray-400">
                        Toca para tachar. Solo lo ves tú.
                    </p>
                </>
            )}
            {/* The same two buttons on every phone: a glance at one must not give the spy away. */}
            <div className="grid w-full shrink-0 grid-cols-2 gap-2">
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    className="min-w-0 px-2"
                    isDisabled={hasAccused}
                    onPress={() => setPanel('accuse')}
                >
                    {hasAccused ? 'Ya has acusado' : 'Acusar'}
                </Button>
                <Button
                    variant="secondary"
                    className="min-w-0 px-2"
                    isDisabled={!secret}
                    onPress={() => setPanel('stop')}
                >
                    Sé dónde estamos
                </Button>
            </div>
        </>
    );
}

function AccusePanel({
    seat,
    state,
    onBack,
    onAccuse,
}: {
    seat: number;
    state: SpyfallState;
    onBack: () => void;
    onAccuse: (accused: number) => void;
}) {
    const [accused, setAccused] = useState<number | null>(null);
    const [sent, setSent] = useState(false);
    return (
        <>
            <div className="flex shrink-0 flex-col gap-1">
                <h2 className="text-2xl font-extrabold text-white short:text-xl">
                    ¿A quién acusas?
                </h2>
                <p className="text-balance text-sm text-gray-300">
                    Solo puedes una vez por ronda. Se para el reloj y votan los demás.
                </p>
            </div>
            <PickPlayer
                players={state.players}
                value={accused}
                onChange={setAccused}
                disabledSeats={[seat]}
                accentClass={acc.solidButton}
                isDisabled={sent}
                aria-label="A quién acusas"
            />
            <div className="flex w-full shrink-0 flex-col gap-2">
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    isDisabled={accused === null || sent}
                    onPress={() => {
                        if (accused === null) return;
                        setSent(true);
                        feedback('lock');
                        onAccuse(accused);
                    }}
                >
                    {accused === null
                        ? 'Elige a alguien'
                        : sent
                          ? 'Parando el reloj…'
                          : `Acusar a ${nameOf(state, accused)}`}
                </Button>
                <Button variant="secondary" fullWidth isDisabled={sent} onPress={onBack}>
                    Volver
                </Button>
            </div>
        </>
    );
}

/** The same screen for everybody but for the small print and what the button says. */
function StopPanel({
    isSpy,
    onBack,
    onStop,
}: {
    isSpy: boolean;
    onBack: () => void;
    onStop: () => void;
}) {
    const [sent, setSent] = useState(false);
    return (
        <>
            <span aria-hidden="true" className="text-5xl">
                🛑
            </span>
            <h2 className="text-2xl font-extrabold text-white">Sé dónde estamos</h2>
            <p className="text-balance text-sm text-gray-300">
                {isSpy
                    ? 'Se para el reloj, todos sabrán que eres espía y tendrás que elegir un lugar. Si aciertas, ganas. Si no, gana la mesa.'
                    : 'Este botón es para el espía. Tú ya sabes dónde estás, pero así nadie sabe quién lo pulsa en serio. Quédate un momento y disimula.'}
            </p>
            <div className="flex w-full flex-col gap-2">
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    isDisabled={sent}
                    onPress={() => {
                        if (!isSpy) {
                            onBack();
                            return;
                        }
                        setSent(true);
                        feedback('lock');
                        onStop();
                    }}
                >
                    {!isSpy ? 'Ya he disimulado' : sent ? 'Parando el reloj…' : 'Parar el reloj'}
                </Button>
                <Button variant="secondary" fullWidth isDisabled={sent} onPress={onBack}>
                    Volver
                </Button>
            </div>
        </>
    );
}

function JuryPhone({ seat, state, onSend }: PhoneProps) {
    const [verdict, setVerdict] = useState<boolean | null>(null);
    const { accusation } = state;
    if (!accusation) return null;
    const accused = nameOf(state, accusation.accused);
    const accuser = nameOf(state, accusation.accuser);
    const isAccused = accusation.accused === seat;
    const isAccuser = accusation.accuser === seat;
    // After a reload the phone has forgotten it answered; the table hasn't.
    const answered = verdict !== null || state.ready.includes(seat);
    const say = (yes: boolean) => {
        setVerdict(yes);
        feedback('lock');
        onSend({ nonce: state.nonce, kind: 'verdict', yes });
    };
    return (
        <>
            <span aria-hidden="true" className="text-6xl short:text-5xl">
                🫵
            </span>
            <h2 className="text-balance break-words text-2xl font-extrabold text-white">
                {isAccused
                    ? `${accuser} te acusa`
                    : isAccuser
                      ? `Acusas a ${accused}`
                      : `${accuser} acusa a ${accused}`}
            </h2>
            <p className="text-balance text-sm text-gray-300">
                {isAccused
                    ? 'Defiéndete en voz alta: el reloj está parado y los demás están votando.'
                    : isAccuser
                      ? `Convence a la mesa. ${juryRule(state)}`
                      : `Escucha a los dos y decide. ${juryRule(state)} Si es inocente, gana el espía.`}
            </p>
            {!isAccused && !isAccuser && !answered && (
                <div className="grid w-full grid-cols-2 gap-2">
                    <Button
                        variant="accent"
                        accentClass={acc.solidButton}
                        className="min-w-0 px-2"
                        onPress={() => say(true)}
                    >
                        Sí, es espía
                    </Button>
                    <Button variant="secondary" className="min-w-0 px-2" onPress={() => say(false)}>
                        No lo veo claro
                    </Button>
                </div>
            )}
            <Answered
                // This phone knows it has voted before the host does: don't leave it waiting.
                state={verdict === null ? state : { ...state, ready: [...state.ready, seat] }}
                seats={jurorSeats(state, accusation)}
                me={seat}
            />
        </>
    );
}

function VotePhone({ seat, state, onSend }: PhoneProps) {
    const [suspect, setSuspect] = useState<number | null>(null);
    const [sent, setSent] = useState(false);
    if (sent || state.ready.includes(seat)) {
        return (
            <>
                <span aria-hidden="true" className="text-6xl short:text-5xl">
                    🗳️
                </span>
                <h2 className="text-balance text-2xl font-extrabold text-white">
                    {suspect === null
                        ? 'Tu voto ya está dentro'
                        : `Has votado a ${nameOf(state, suspect)}`}
                </h2>
                <p className="text-sm text-gray-300">Mete prisa a quien falta.</p>
                <Answered state={{ ...state, ready: [...state.ready, seat] }} me={seat} />
            </>
        );
    }
    return (
        <>
            <div className="flex shrink-0 flex-col gap-1">
                <Eyebrow className={acc.text}>Votación final</Eyebrow>
                <h2 className="text-2xl font-extrabold text-white short:text-xl">
                    {state.spyCount > 1 ? 'Señala a un espía' : '¿Quién es el espía?'}
                </h2>
                <p className="text-sm text-gray-300">Con un empate, se escapa.</p>
            </div>
            <PickPlayer
                players={state.players}
                value={suspect}
                onChange={setSuspect}
                disabledSeats={[seat]}
                accentClass={acc.solidButton}
                aria-label="Quién crees que es el espía"
            />
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                fullWidth
                className="shrink-0"
                isDisabled={suspect === null}
                onPress={() => {
                    if (suspect === null) return;
                    setSent(true);
                    feedback('lock');
                    onSend({ nonce: state.nonce, kind: 'vote', seat: suspect });
                }}
            >
                {suspect === null ? 'Elige a alguien' : `Votar a ${nameOf(state, suspect)}`}
            </Button>
        </>
    );
}

function GuessPhone({ seat, state, crossed, onSend }: PhoneProps & { crossed: string[] }) {
    const [place, setPlace] = useState<string | null>(null);
    const [sent, setSent] = useState(false);
    if (state.guesser === null) return null;
    if (state.guesser !== seat) {
        return (
            <>
                <span aria-hidden="true" className="text-6xl">
                    🛑
                </span>
                <h2 className="text-balance break-words text-2xl font-extrabold text-white">
                    {nameOf(state, state.guesser)} es espía y ha parado el reloj
                </h2>
                <p className="text-balance text-sm text-gray-300">
                    Está eligiendo el lugar. Ni una palabra, ni una ceja.
                </p>
            </>
        );
    }
    return (
        <>
            <div className="flex shrink-0 flex-col gap-1">
                <h2 className="text-2xl font-extrabold text-white short:text-xl">¿Dónde estáis?</h2>
                <p className="text-sm text-gray-300">Un solo intento. Todos te miran.</p>
            </div>
            <PickPlace
                places={state.pool}
                crossed={crossed}
                value={place}
                onChange={setPlace}
                isDisabled={sent}
            />
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                fullWidth
                className="shrink-0"
                isDisabled={place === null || sent}
                onPress={() => {
                    if (place === null) return;
                    setSent(true);
                    feedback('lock');
                    onSend({ nonce: state.nonce, kind: 'guess', place });
                }}
            >
                {place === null ? 'Elige un lugar' : `Estamos en: ${place}`}
            </Button>
        </>
    );
}

function FinalPhone({
    seat,
    state,
    controls,
}: {
    seat: number;
    state: SpyfallState;
    controls?: ReactNode;
}) {
    const board = standings(state);
    const top = leadersOf(board);
    const score = state.scores[seat] ?? 0;
    const rank = score > 0 ? rankOf(board, seat) : 0;
    const won = rank === 1;
    useCue(won ? 'success' : 'fail', true, 'final');
    return (
        <PhoneStage>
            <RankCard
                // Without a point there is no place to celebrate, whoever else has none.
                rank={rank}
                fallbackEmoji={spyfallManifest.emoji}
                accent={acc}
                title={won && top.length > 1 ? '¡Empate en lo más alto!' : undefined}
                caption={pointsLabel(score)}
                hint={
                    won
                        ? 'La agencia te ofrece un contrato fijo.'
                        : top.length === 0
                          ? 'Nadie ha puntuado. Esto pide revancha.'
                          : `Gana ${listNames(top.map((line) => line.name))} con ${pointsLabel(top[0].score)}.`
                }
            />
            <PlayerChips
                aria-label="Marcador"
                players={board.map((line) => ({
                    seat: line.id,
                    name: line.name,
                    note: String(line.score),
                }))}
                me={seat}
                accentChip={acc.chip}
            />
            {controls}
        </PhoneStage>
    );
}
