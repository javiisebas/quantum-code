'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button, FOCUS_RING_LIGHT } from '@/platform/ui/Button';
import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { TextInput } from '@/platform/ui/TextInput';
import { ClassnameHelper } from '@/platform/util/classnames';
import { FormEvent, ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { likeness, likenessToWord, normalize } from './compare';
import {
    CHOOSE_SECONDS,
    clueProblem,
    COMPARE_SECONDS,
    type Flaw,
    type GiverSecret,
    MAX_CLUE_LENGTH,
    MAX_GUESS_LENGTH,
    type PhoneInput,
    type PistaState,
} from './domain';
import { acc, nameOf, tipFor } from './look';
import { PISTA_UNICA_ID, pistaUnicaManifest } from './manifest';
import { ClueCards, Final, LastCard, Progress, Result } from './parts';

/** Pista única phone: join + name, then this player's live view of the card. */
export function PistaUnicaPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={PISTA_UNICA_ID} code={code}>
            {(session) => <PistaPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

/** `Omit` over each member of the union, so that every kind keeps its own fields. */
type WithoutNonce<T> = T extends unknown ? Omit<T, 'nonce'> : never;
type Send = (value: WithoutNonce<PhoneInput>) => void;

function PistaPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<PistaState>({ game: PISTA_UNICA_ID, code });
    // Nothing is ever written for the guesser; not asking is only to save the trips.
    const secret = usePrivateState<GiverSecret>({
        game: PISTA_UNICA_ID,
        code,
        round: state?.channel ?? 0,
        seat,
        seatToken,
        active:
            !!state &&
            state.guesser !== seat &&
            state.phase !== 'result' &&
            state.phase !== 'final',
    });

    if (!state) return <LiveWaiting name={session.name} emoji={pistaUnicaManifest.emoji} />;
    return <PistaPhoneView {...session} state={state} secret={secret} />;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function PistaPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    controls,
}: Session & {
    state: PistaState;
    secret: GiverSecret | null;
    /** The host's buttons, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: PISTA_UNICA_ID,
        code,
        seat,
        seatToken,
    });
    const { phase, nonce, last } = state;
    const send: Send = (value) => submit(state.channel, { ...value, nonce });

    const isGuesser = state.guesser === seat;
    const isMyTurn =
        phase === 'guess'
            ? isGuesser
            : phase === 'choose'
              ? state.picker === seat
              : (phase === 'clues' || phase === 'compare') && !isGuesser;
    useCue('turn', isMyTurn, `${nonce}-${phase}`);
    useCue('success', isGuesser && phase === 'result' && last?.outcome === 'hit', nonce);
    useCue('fail', isGuesser && phase === 'result' && last?.outcome === 'miss', nonce);

    if (!state.players.some((player) => player.seat === seat)) return <LateJoinCard name={name} />;

    if (phase === 'final') {
        return (
            <PhoneStage>
                <Final
                    state={state}
                    controls={
                        controls ?? (
                            <p className="shrink-0 text-sm text-gray-400">
                                El anfitrión puede empezar otra partida.
                            </p>
                        )
                    }
                />
            </PhoneStage>
        );
    }

    // The secret of the previous card may still be on its way out: never show a stale word.
    const current = secret?.nonce === nonce ? secret : null;

    return (
        <PhoneStage>
            {phase === 'result' ? (
                <>
                    <Result state={state} me={seat} />
                    {!isGuesser && last?.outcome === 'miss' && (
                        <Forgive key={nonce} seat={seat} state={state} send={send} />
                    )}
                </>
            ) : isGuesser ? (
                <GuesserPhone key={nonce} state={state} send={send} />
            ) : (
                <GiverPhone key={nonce} seat={seat} state={state} secret={current} send={send} />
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

/* ------------------------------------------------------------------ guessing */

function GuesserPhone({ state, send }: { state: PistaState; send: Send }) {
    const [draft, setDraft] = useState('');
    const [sent, setSent] = useState(false);
    const { phase, players, last } = state;

    if (phase !== 'guess') {
        return (
            <>
                <div>
                    <Eyebrow className={acc.text}>Te toca adivinar</Eyebrow>
                    <h2 className="mt-1 text-balance text-2xl font-extrabold text-white">
                        {phase === 'choose'
                            ? 'Están eligiendo la palabra'
                            : phase === 'clues'
                              ? 'Están escribiendo las pistas'
                              : 'Están tachando las repetidas'}
                    </h2>
                </div>
                {phase !== 'choose' && <Progress state={state} />}
                {last ? (
                    <LastCard entry={last} players={players} />
                ) : (
                    <>
                        <span aria-hidden="true" className="text-6xl short:text-5xl">
                            🙈
                        </span>
                        <p className="text-sm text-gray-400">{tipFor(state.guesser)}</p>
                    </>
                )}
            </>
        );
    }

    const text = draft.trim();
    const canAnswer = normalize(text) !== '';
    const answer = (value: { kind: 'guess'; text: string } | { kind: 'pass' }) => {
        setSent(true);
        feedback('lock');
        send(value);
    };
    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (canAnswer) answer({ kind: 'guess', text });
    };

    return (
        <>
            <div>
                <Eyebrow className={acc.text}>
                    {state.cancelledCount === 0
                        ? 'Ninguna repetida'
                        : `Anuladas: ${state.cancelledCount}`}
                </Eyebrow>
                <h2 className="mt-1 text-2xl font-extrabold text-white">¿Qué palabra es?</h2>
            </div>
            <ClueCards clues={state.clues} players={players} />
            {sent ? (
                <p role="status" className="text-sm text-gray-300">
                    Redoble de tambores…
                </p>
            ) : (
                <form onSubmit={onSubmit} className="flex w-full flex-col gap-3">
                    <TextInput
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        maxLength={MAX_GUESS_LENGTH}
                        placeholder="Tu respuesta"
                        aria-label="Tu respuesta"
                        autoComplete="off"
                        enterKeyHint="send"
                    />
                    <div className="grid grid-cols-2 gap-3">
                        <Button variant="secondary" onPress={() => answer({ kind: 'pass' })}>
                            Paso
                        </Button>
                        <Button
                            type="submit"
                            variant="accent"
                            accentClass={acc.solidButton}
                            isDisabled={!canAnswer}
                        >
                            Responder
                        </Button>
                    </div>
                    <p className="text-xs text-gray-400">
                        Un solo intento. Si fallas, perdéis también la carta siguiente.
                    </p>
                </form>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ giving clues */

interface GiverProps {
    seat: number;
    state: PistaState;
    secret: GiverSecret;
    send: Send;
}

function GiverPhone({
    secret,
    ...props
}: Omit<GiverProps, 'secret'> & { secret: GiverSecret | null }) {
    const { state, seat } = props;
    // Both channels tell the same story, but either may be a moment ahead of the other.
    const isHere =
        state.phase === 'choose'
            ? !!secret?.words.length
            : state.phase === 'compare'
              ? !!secret?.clues.length
              : !!secret?.word;
    if (!secret || !isHere) return <p className="text-sm text-gray-300">Un momento…</p>;
    switch (state.phase) {
        case 'choose':
            return <ChooseWord {...props} secret={secret} />;
        case 'clues':
            return <WriteClues {...props} secret={secret} />;
        case 'compare':
            return <CompareClues {...props} secret={secret} />;
        default:
            return (
                <>
                    <MysteryWord word={secret.word} />
                    <ClueCards clues={state.clues} players={state.players} />
                    <p className="text-balance text-lg font-bold text-white">
                        {nameOf(state.players, state.guesser)} está pensando
                    </p>
                    <p className="text-sm text-gray-400">
                        {POKER_FACES[seat % POKER_FACES.length]}
                    </p>
                </>
            );
    }
}

const POKER_FACES = [
    'Cara de póker. Ni una ceja.',
    'No asientas. Se te nota.',
    'Mira a otro lado, disimula.',
    'Nada de carraspear.',
];

function MysteryWord({ word }: { word: string | null }) {
    return (
        <div
            className={ClassnameHelper.join(
                'w-full rounded-2xl px-4 py-4 ring-1 ring-inset short:py-3',
                acc.highlight,
            )}
        >
            <Eyebrow>La palabra es</Eyebrow>
            <p className="mt-1 break-words text-3xl font-extrabold text-white">{word}</p>
        </div>
    );
}

function ChooseWord({ seat, state, secret, send }: GiverProps) {
    const [chosen, setChosen] = useState<number | null>(null);
    const isPicker = state.picker === seat;
    const guesser = nameOf(state.players, state.guesser);
    return (
        <>
            <div>
                <Eyebrow className={acc.text}>Adivina {guesser}</Eyebrow>
                <h2 className="mt-1 text-balance text-2xl font-extrabold text-white">
                    {isPicker
                        ? 'Elige la palabra'
                        : `${nameOf(state.players, state.picker)} elige la palabra`}
                </h2>
            </div>
            <Countdown endsAt={state.endsAt} totalMs={CHOOSE_SECONDS * 1_000} />
            <ul className="flex w-full flex-col gap-3">
                {secret.words.map((word, index) => (
                    <li key={word}>
                        <button
                            type="button"
                            disabled={!isPicker}
                            aria-pressed={chosen === index}
                            onClick={() => {
                                setChosen(index);
                                feedback('lock');
                                send({ kind: 'pick', index });
                            }}
                            className={ClassnameHelper.join(
                                'w-full break-words rounded-2xl px-5 py-5 text-2xl font-bold text-white ring-1 ring-inset transition short:py-4',
                                FOCUS_RING_LIGHT,
                                chosen === index
                                    ? acc.highlight
                                    : 'bg-white/5 ring-white/15 enabled:hover:bg-white/10 disabled:opacity-70',
                            )}
                        >
                            {word}
                        </button>
                    </li>
                ))}
            </ul>
            <p className="text-sm text-gray-400">Que {guesser} no mire tu móvil.</p>
        </>
    );
}

function WriteClues({ seat, state, secret, send }: GiverProps) {
    const count = state.cluesPerPlayer;
    const word = secret.word ?? '';
    const [drafts, setDrafts] = useState<string[]>(() => Array.from({ length: count }, () => ''));
    const [sent, setSent] = useState<string[] | null>(null);
    const [editing, setEditing] = useState(false);
    const given = sent ?? (secret.mine.length > 0 ? secret.mine : null);
    const isDone = given !== null && given.length === count && !editing;

    const clues = drafts.map((draft) => draft.trim());
    const twins = count === 2 && likeness(clues[0], clues[1]) !== null;
    const usable = clues.filter((clue) => clueProblem(clue, word) === null);
    const canSend = usable.length === count && !twins;
    const give = (values: string[]) => {
        setSent(values);
        setEditing(false);
        feedback('lock');
        send({ kind: 'clues', clues: values });
    };
    const timer = (
        <Countdown
            endsAt={state.endsAt}
            totalMs={state.clueSeconds * 1_000}
            onDone={() => {
                // Better half an idea than none: whatever is written when time runs out counts.
                if (!isDone && usable.length > 0) give(usable);
            }}
        />
    );

    if (isDone) {
        return (
            <>
                <MysteryWord word={word} />
                <p className="text-balance text-lg text-gray-300">
                    {count === 1 ? 'Tu pista: ' : 'Tus pistas: '}
                    <strong className="text-white">{given.join(' y ')}</strong>
                </p>
                {timer}
                <Progress state={state} me={seat} />
                <Button
                    variant="secondary"
                    size="md"
                    onPress={() => {
                        setDrafts(given);
                        setEditing(true);
                    }}
                >
                    {count === 1 ? 'Cambiarla' : 'Cambiarlas'}
                </Button>
            </>
        );
    }

    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (canSend) give(clues);
    };
    const advice = adviceFor(clues, word, twins);
    return (
        <>
            <MysteryWord word={word} />
            {timer}
            <form onSubmit={onSubmit} className="flex w-full flex-col gap-3">
                {drafts.map((draft, index) => (
                    <TextInput
                        key={index}
                        value={draft}
                        onChange={(event) =>
                            setDrafts(
                                drafts.map((other, at) =>
                                    at === index ? event.target.value : other,
                                ),
                            )
                        }
                        maxLength={MAX_CLUE_LENGTH}
                        placeholder={count === 1 ? 'Tu pista' : `Tu pista ${index + 1}`}
                        aria-label={count === 1 ? 'Tu pista' : `Tu pista ${index + 1}`}
                        autoComplete="off"
                        enterKeyHint={index === count - 1 ? 'send' : 'next'}
                    />
                ))}
                <Button
                    type="submit"
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    isDisabled={!canSend}
                >
                    {count === 1 ? 'Dar la pista' : 'Dar las pistas'}
                </Button>
                <p
                    role="status"
                    className={ClassnameHelper.join(
                        'min-h-8 text-balance text-xs',
                        advice ? 'text-amber-300' : 'text-gray-400',
                    )}
                >
                    {advice ?? 'Una sola palabra. Si a otro se le ocurre la misma, se anulan.'}
                </p>
            </form>
        </>
    );
}

const adviceFor = (clues: string[], word: string, twins: boolean): string | null => {
    const problems = clues.map((clue) => clueProblem(clue, word));
    if (problems.includes('word')) return 'Esa es la palabra. Así es muy fácil.';
    if (problems.includes('spaces')) return 'Una sola palabra, sin espacios.';
    if (twins) return 'Tus dos pistas son casi la misma: se anularían entre ellas.';
    return clues.some((clue) => likenessToWord(clue, word) !== null)
        ? 'Se parece mucho a la palabra: saldrá anulada, salvo que la mesa la salve.'
        : null;
};

/* ------------------------------------------------------------------ comparing */

const flawLabel = (flaw: Flaw | null): string => {
    switch (flaw?.kind) {
        case 'repeated':
            return 'Repetida';
        case 'similar':
            return `Como «${flaw.to}»`;
        case 'word':
            return 'Se parece a la palabra';
        default:
            return 'Vale';
    }
};

function CompareClues({ seat, state, secret, send }: GiverProps) {
    const [mine, setMine] = useState<number[] | null>(null);
    const flips = mine ?? secret.flips;
    const isDone = state.ready.includes(seat);
    const cancelled = secret.clues.filter((clue) => !clue.kept).length;

    const toggle = (id: number) => {
        const next = flips.includes(id) ? flips.filter((other) => other !== id) : [...flips, id];
        setMine(next);
        feedback('tap');
        send({ kind: 'compare', flips: next, ok: false });
    };

    return (
        <>
            <div>
                <div className="flex items-center justify-center gap-3">
                    <Eyebrow className={ClassnameHelper.join('min-w-0 break-words', acc.text)}>
                        {secret.word}
                    </Eyebrow>
                    <Countdown endsAt={state.endsAt} totalMs={COMPARE_SECONDS * 1_000} />
                </div>
                <h2 className="mt-1 text-balance text-2xl font-extrabold text-white short:text-xl">
                    {cancelled === 0
                        ? 'Ninguna repetida'
                        : cancelled === 1
                          ? 'Una pista anulada'
                          : `${cancelled} pistas anuladas`}
                </h2>
                <p className="mt-1 text-balance text-sm text-gray-400">
                    ¿Alguna está mal? Tócala para cambiarla. Decide la mayoría ({state.majority}).
                </p>
            </div>
            <ul className="grid w-full grid-cols-2 gap-2">
                {secret.clues.map(({ id, text, flaw, kept, votes }) => {
                    const overruled = votes >= state.majority;
                    const lives = kept !== overruled;
                    return (
                        <li key={id}>
                            <button
                                type="button"
                                aria-pressed={flips.includes(id)}
                                aria-label={`${kept ? 'Anular' : 'Recuperar'} «${text}»`}
                                onClick={() => toggle(id)}
                                className={ClassnameHelper.join(
                                    'flex h-full min-h-12 w-full flex-col items-center justify-center rounded-2xl px-3 py-2 ring-inset transition',
                                    FOCUS_RING_LIGHT,
                                    lives ? acc.highlight : 'bg-white/5 ring-white/10',
                                    flips.includes(id) ? 'ring-2 ring-amber-300' : 'ring-1',
                                )}
                            >
                                <span
                                    className={ClassnameHelper.join(
                                        'max-w-full break-words font-bold',
                                        lives ? 'text-white' : 'text-gray-400 line-through',
                                    )}
                                >
                                    {text}
                                </span>
                                <span className="max-w-full truncate text-xs text-gray-300">
                                    {votes > 0
                                        ? `${kept ? 'Anular' : 'Recuperar'}: ${votes} de ${state.majority}`
                                        : flawLabel(flaw)}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {isDone ? (
                <Progress state={state} me={seat} />
            ) : (
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    className="shrink-0"
                    onPress={() => {
                        setMine(flips);
                        feedback('lock');
                        send({ kind: 'compare', flips, ok: true });
                    }}
                >
                    Así está bien
                </Button>
            )}
        </>
    );
}

/* ------------------------------------------------------------------ after a miss */

/** «Automóvil» for «coche»: no rule can tell, but the table can. */
function Forgive({ seat, state, send }: { seat: number; state: PistaState; send: Send }) {
    const [mine, setMine] = useState<boolean | null>(null);
    const yes = mine ?? state.ready.includes(seat);
    return (
        <div className="flex shrink-0 flex-col items-center gap-1">
            <Button
                variant="secondary"
                size="md"
                aria-pressed={yes}
                onPress={() => {
                    setMine(!yes);
                    feedback('tap');
                    send({ kind: 'forgive', yes: !yes });
                }}
            >
                {yes ? 'Mejor no' : 'Venga, se la damos'}
            </Button>
            <p className="text-xs text-gray-400">
                {state.ready.length} de {state.majority} votos para darla por buena
            </p>
        </div>
    );
}
