'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button, FOCUS_RING } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { RankCard } from '@/platform/ui/Podium';
import { Surface } from '@/platform/ui/Surface';
import { TextArea } from '@/platform/ui/TextInput';
import { ClassnameHelper } from '@/platform/util/classnames';
import { FormEvent, KeyboardEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { listNames, pointsLabel, votesLabel } from '../_shared/text';
import { CheerBar } from './Cheers';
import {
    CheerInput,
    ChispasState,
    cleanAnswer,
    leaders,
    MAX_ANSWER_LENGTH,
    OwnSecret,
    PhoneInput,
    picksNeeded,
    rankOf,
    standings,
    VoteInput,
    votesEach,
    WriteInput,
} from './domain';
import { acc } from './look';
import { CHISPAS_ID, chispasManifest } from './manifest';
import {
    BestAnswerLine,
    PhaseLine,
    Progress,
    progressLabel,
    RevealStage,
    useReveal,
} from './parts';
import { recall, remember } from './remembered';
import { usePassed } from './use-passed';

/** Typing stops for this long and the draft goes to the host, in case time runs out. */
const DRAFT_MS = 1_200;

/** Chispas phone: join + name, then this player's live view of the round. */
export function ChispasPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={CHISPAS_ID} code={code}>
            {(session) => <ChispasPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function ChispasPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<ChispasState>({ game: CHISPAS_ID, code });
    // Which answer is mine comes over this seat's own channel: in the public state it would tell
    // the whole table who wrote what.
    const secret = usePrivateState<OwnSecret>({
        game: CHISPAS_ID,
        code,
        round: state?.inputRound ?? 0,
        seat,
        seatToken,
        active: state?.phase === 'vote',
    });

    if (!state) return <LiveWaiting name={session.name} emoji={chispasManifest.emoji} />;
    return <ChispasPhoneView {...session} state={state} secret={secret} />;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function ChispasPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    cheers,
    controls,
}: Session & {
    state: ChispasState;
    secret: OwnSecret | null;
    /** The table's reactions, when this device is also running the game. */
    cheers?: Record<number, CheerInput>;
    /** The host's button, in that same case. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: CHISPAS_ID,
        code,
        seat,
        seatToken,
    });
    const { inputRound, phase, nonce } = state;
    const send = useCallback(
        (value: PhoneInput) => submit(inputRound, value),
        [submit, inputRound],
    );

    const inGame = state.players.some((player) => player.seat === seat);
    useCue('turn', inGame && (phase === 'write' || phase === 'vote'), nonce);

    if (!inGame) return <LateJoinCard name={name} />;
    if (phase === 'final') return <FinalPhone seat={seat} state={state} controls={controls} />;

    return (
        <PhoneStage
            className={ClassnameHelper.join(
                'gap-4 short:gap-3',
                // From the top: the keyboard covers the bottom half, and centred it would cover
                // the button too.
                phase === 'write' && '[justify-content:flex-start]',
            )}
        >
            {phase === 'write' ? (
                <WritePhone key={nonce} seat={seat} state={state} onSend={send} />
            ) : phase === 'vote' ? (
                <VotePhone
                    key={nonce}
                    seat={seat}
                    state={state}
                    // One from the round before may still be on its way out.
                    secret={secret?.nonce === nonce ? secret : null}
                    onSend={send}
                />
            ) : (
                <>
                    <RevealStage key={nonce} state={state} me={seat} />
                    <MyRound seat={seat} state={state} />
                    <CheerBar
                        key={`cheer-${nonce}`}
                        nonce={nonce}
                        seat={seat}
                        others={cheers}
                        onSend={send}
                    />
                </>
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

const Prompt = ({ children }: { children: string }) => (
    <h2 className="w-full text-balance break-words text-2xl font-extrabold text-white short:text-xl">
        {children}
    </h2>
);

function WritePhone({
    seat,
    state,
    onSend,
}: {
    seat: number;
    state: ChispasState;
    onSend: (value: WriteInput) => void;
}) {
    const { nonce } = state;
    const [saved] = useState(() => recall(seat, nonce));
    const [draft, setDraft] = useState(saved.text);
    const [done, setDone] = useState(saved.done);
    const text = cleanAnswer(draft);
    const timeUp = usePassed(state.endsAt === null ? [] : [state.endsAt]) > 0;

    // At once when it is final or time is up; a while after the last keystroke when it is not.
    const final = done || (timeUp && text !== '');
    useEffect(() => {
        const deliver = () => {
            remember(seat, { nonce, text: draft, done: final });
            onSend({ nonce, text: draft, done: final });
        };
        if (final) {
            deliver();
            return;
        }
        // A draft rubbed out has to reach the host too, or time would run out on the old one.
        const timer = window.setTimeout(deliver, DRAFT_MS);
        return () => window.clearTimeout(timer);
    }, [seat, nonce, draft, final, onSend]);

    /** Said at once: the host may be about to close with the one that was sent. */
    const reopen = () => {
        setDone(false);
        onSend({ nonce, text: draft, done: false });
    };

    if (final) {
        return (
            <>
                <PhaseLine state={state}>¡Enviada!</PhaseLine>
                <Surface tone="inset" radius="2xl" className="w-full p-5">
                    <p className="text-sm text-gray-400">{state.prompt}</p>
                    <p className="mt-2 break-words text-xl font-bold text-white">{text}</p>
                </Surface>
                <Progress state={state} me={seat} />
                {!timeUp && (
                    <Button variant="secondary" size="md" onPress={reopen}>
                        Cambiarla
                    </Button>
                )}
            </>
        );
    }

    const finish = () => {
        if (!text) return;
        setDone(true);
        feedback('lock');
    };

    return (
        <>
            <PhaseLine
                state={state}
            >{`Ahora escribe · ${state.round}/${state.totalRounds}`}</PhaseLine>
            <Prompt>{state.prompt}</Prompt>
            {timeUp ? (
                <p className="text-gray-300">
                    Se acabó el tiempo. Esta vez te toca votar y reírte.
                </p>
            ) : (
                <form
                    onSubmit={(event: FormEvent) => {
                        event.preventDefault();
                        finish();
                    }}
                    className="flex w-full flex-col gap-3"
                >
                    <TextArea
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event: KeyboardEvent) => {
                            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                            event.preventDefault();
                            finish();
                        }}
                        maxLength={MAX_ANSWER_LENGTH}
                        rows={2}
                        autoFocus
                        autoComplete="off"
                        enterKeyHint="send"
                        className="text-lg"
                        placeholder={
                            state.target === seat ? 'Va sobre ti. Defiéndete…' : 'Algo con chispa…'
                        }
                        aria-label="Tu respuesta"
                    />
                    <Button
                        type="submit"
                        variant="accent"
                        accentClass={acc.solidButton}
                        fullWidth
                        isDisabled={!text}
                    >
                        {text ? 'Enviar' : 'Escribe algo para enviarlo'}
                    </Button>
                </form>
            )}
            <p className="text-sm text-gray-400">
                {state.ready.length === 0
                    ? 'Nadie sabrá que es tuya hasta el final.'
                    : progressLabel(state, state.ready.length)}
            </p>
        </>
    );
}

function VotePhone({
    seat,
    state,
    secret,
    onSend,
}: {
    seat: number;
    state: ChispasState;
    secret: OwnSecret | null;
    onSend: (value: VoteInput) => void;
}) {
    const { nonce, options } = state;
    const [picks, setPicks] = useState(() => recall(seat, nonce).picks);

    // After a reload, say again what was chosen: it may never have left this phone.
    useEffect(() => {
        const { picks: saved } = recall(seat, nonce);
        if (saved.length > 0) onSend({ nonce, picks: saved });
    }, [seat, nonce, onSend]);

    if (!secret) {
        return (
            <>
                <PhaseLine state={state}>A votar</PhaseLine>
                <p className="text-sm text-gray-300">Barajando las respuestas…</p>
            </>
        );
    }

    const { own } = secret;
    const needed = picksNeeded(state.players.length, options, own);
    const double = votesEach(state.players.length) === 2;
    const left = needed - picks.length;

    const toggle = (id: number) => {
        const next = picks.includes(id)
            ? // With a single vote, tapping it again is no way to take it back: choose another.
              needed === 1
                ? picks
                : picks.filter((pick) => pick !== id)
            : needed === 1
              ? [id]
              : left > 0
                ? [...picks, id]
                : [...picks.slice(0, -1), id];
        setPicks(next);
        feedback(next.length === needed ? 'lock' : 'tap');
        remember(seat, { nonce, picks: next });
        onSend({ nonce, picks: next });
    };

    const ask = !double
        ? '¿Cuál te hace más gracia?'
        : picks.length === 0
          ? 'Primero, tu favorita'
          : 'Y ahora, la segunda';

    return (
        <>
            <PhaseLine state={state}>{left > 0 ? ask : '¡Votado!'}</PhaseLine>
            <p className="w-full text-balance break-words text-lg font-bold text-white short:text-base">
                {state.prompt}
            </p>
            <ul className="flex w-full flex-col gap-2">
                {options
                    .filter(({ id }) => id !== own)
                    .map(({ id, text }) => {
                        const position = picks.indexOf(id);
                        const chosen = position !== -1;
                        return (
                            <li key={id}>
                                <button
                                    type="button"
                                    aria-pressed={chosen}
                                    onClick={() => toggle(id)}
                                    className={ClassnameHelper.join(
                                        'flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left font-semibold text-white ring-1 ring-inset transition active:scale-[0.99]',
                                        FOCUS_RING,
                                        chosen
                                            ? acc.highlight
                                            : 'bg-white/5 ring-white/15 hover:bg-white/10',
                                        left === 0 && !chosen && 'text-gray-400',
                                    )}
                                >
                                    <span className="min-w-0 flex-1 break-words">{text}</span>
                                    {chosen && (
                                        <span
                                            className={ClassnameHelper.join('shrink-0', acc.text)}
                                        >
                                            {double ? (position === 0 ? '⚡⚡' : '⚡') : '⚡'}
                                        </span>
                                    )}
                                </button>
                            </li>
                        );
                    })}
            </ul>
            {left > 0 ? (
                own !== null && (
                    <p className="text-xs text-gray-400">
                        La tuya también se vota, pero no puedes elegirla.
                    </p>
                )
            ) : (
                <Progress state={state} me={seat} />
            )}
        </>
    );
}

/** What the round has meant for this player, once the whole table has seen it. */
function MyRound({ seat, state }: { seat: number; state: ChispasState }) {
    const { done } = useReveal(state);
    if (!done) return null;
    const mine = state.result.find(({ seats }) => seats.includes(seat));
    const board = standings(state);
    const score = state.scores[seat] ?? 0;
    const top = leaders(board);
    const leading = top.some((line) => line.seat === seat);
    return (
        <div role="status" className="flex shrink-0 flex-col items-center gap-1">
            <p className="text-xl font-extrabold text-white">
                {!mine ? (
                    'Te has quedado en blanco'
                ) : mine.gained === 0 ? (
                    'La tuya, ni un voto'
                ) : (
                    <>
                        <span className={acc.text}>+{mine.gained}</span>
                        {mine.votes.length > 0 && ` · ${votesLabel(mine.votes.length)}`}
                    </>
                )}
            </p>
            <p className="text-balance text-sm text-gray-300">
                {score === 0
                    ? 'Aún no has puntuado.'
                    : `Llevas ${pointsLabel(score)}, vas en el puesto ${rankOf(board, seat)}.`}{' '}
                {top[0] &&
                    !leading &&
                    `Manda ${listNames(top.map((line) => line.name))} con ${top[0].score}.`}
            </p>
        </div>
    );
}

function FinalPhone({
    seat,
    state,
    controls,
}: {
    seat: number;
    state: ChispasState;
    controls?: ReactNode;
}) {
    const board = standings(state);
    const top = leaders(board);
    const score = state.scores[seat] ?? 0;
    const rank = score > 0 ? rankOf(board, seat) : 0;
    const won = rank === 1;
    useCue(won ? 'success' : 'fail', true, 'final');
    return (
        <PhoneStage className="gap-4 short:gap-3">
            <RankCard
                // Without a point there is no place to celebrate, whoever else has none.
                rank={rank}
                fallbackEmoji={chispasManifest.emoji}
                accent={acc}
                title={won && top.length > 1 ? '¡Empate en lo más alto!' : undefined}
                caption={pointsLabel(score)}
                hint={
                    won
                        ? 'La gracia de la mesa eres tú.'
                        : top[0]
                          ? `Gana ${listNames(top.map((line) => line.name))} con ${pointsLabel(top[0].score)}.`
                          : 'Nadie ha puntuado. Esto pide revancha.'
                }
            />
            <BestAnswerLine state={state} />
            <div className="flex w-full flex-col items-center gap-2">
                <Eyebrow>Marcador</Eyebrow>
                <PlayerChips
                    aria-label="Marcador"
                    players={board.map((line) => ({ ...line, note: String(line.score) }))}
                    me={seat}
                    accentChip={acc.chip}
                />
            </div>
            {controls}
        </PhoneStage>
    );
}
