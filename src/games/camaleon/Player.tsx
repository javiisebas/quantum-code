'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button, FOCUS_RING } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PickPlayer } from '@/platform/ui/PickPlayer';
import { RankCard } from '@/platform/ui/Podium';
import { Segmented } from '@/platform/ui/Segmented';
import { TextInput } from '@/platform/ui/TextInput';
import { ClassnameHelper } from '@/platform/util/classnames';
import { FormEvent, ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { SecretCard } from '../_shared/secret/SecretCard';
import { listNames, pointsLabel } from '../_shared/text';
import { Board } from './Board';
import {
    type CamaleonState,
    cleanWord,
    MAX_CLUE_LENGTH,
    type PhoneInput,
    type Secret,
    speakingSeat,
    standings,
} from './domain';
import { acc } from './look';
import { CAMALEON_ID, camaleonManifest } from './manifest';
import { Heading, LastShot, nameOf, Result, Score, VoteClock } from './parts';
import type { Topic } from './topic';

/** El Camaleón phone: join + name, then this player's live view of the round. */
export function CamaleonPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={CAMALEON_ID} code={code}>
            {(session) => <CamaleonPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function CamaleonPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<CamaleonState>({ game: CAMALEON_ID, code });
    const secret = usePrivateState<Secret>({
        game: CAMALEON_ID,
        code,
        round: state?.secretRound ?? 0,
        seat,
        seatToken,
        active: state?.phase === 'clues' || state?.phase === 'vote',
    });

    if (!state) return <LiveWaiting name={session.name} emoji={camaleonManifest.emoji} />;
    return <CamaleonPhoneView {...session} state={state} secret={secret} />;
}

interface PhaseProps {
    seat: number;
    state: CamaleonState;
    send: (value: PhoneInput) => void;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function CamaleonPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    controls,
}: Session & {
    state: CamaleonState;
    secret: Secret | null;
    /** The host's buttons, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: CAMALEON_ID,
        code,
        seat,
        seatToken,
    });
    const { phase, nonce } = state;
    const inGame = state.players.some((player) => player.seat === seat);
    const isMyTurn =
        inGame &&
        ((phase === 'pick' && state.picker === seat) ||
            (phase === 'clues' && (state.clueMode === 'typed' || speakingSeat(state) === seat)) ||
            phase === 'vote');
    useCue('turn', isMyTurn, `${nonce}-${phase}`);

    if (!inGame) return <LateJoinCard name={name} />;
    if (phase === 'final') return <FinalPhone seat={seat} state={state} controls={controls} />;

    const phaseProps: PhaseProps = {
        seat,
        state,
        send: (value) => submit(state.inputRound, value),
    };
    // A card from the previous round may still be on its way out: never show a stale word.
    const card = (
        <Card key={nonce} state={state} secret={secret?.nonce === nonce ? secret : null} />
    );

    return (
        <PhoneStage>
            <div className="flex w-full flex-col items-center gap-4 short:gap-3">
                {phase === 'pick' ? (
                    <PickPhone key={nonce} {...phaseProps} />
                ) : phase === 'clues' ? (
                    <CluesPhone key={nonce} {...phaseProps} card={card} />
                ) : phase === 'vote' ? (
                    <VotePhone key={nonce} {...phaseProps} card={card} />
                ) : phase === 'guess' ? (
                    <GuessPhone key={nonce} {...phaseProps} />
                ) : (
                    <Result key={nonce} state={state} size="phone" me={seat} />
                )}
                {failing && (
                    <p role="status" className="text-sm text-amber-300">
                        Sin conexión. Lo seguimos intentando…
                    </p>
                )}
                {controls}
            </div>
        </PhoneStage>
    );
}

function Card({ state, secret }: { state: CamaleonState; secret: Secret | null }) {
    return (
        <SecretCard accentClass={acc.highlight} hint="Mantén pulsado para ver si eres el camaleón">
            {secret === null ? (
                <p className="text-sm text-gray-300">Repartiendo…</p>
            ) : secret.cell === null ? (
                <div className="flex flex-col gap-1">
                    <Eyebrow>Disimula</Eyebrow>
                    <p className="text-2xl font-extrabold text-white">Eres el camaleón 🦎</p>
                    <p className="text-sm text-gray-300">Escucha y averigua la palabra.</p>
                </div>
            ) : (
                <div className="flex flex-col gap-1">
                    <Eyebrow>La palabra secreta</Eyebrow>
                    <p className="break-words text-2xl font-extrabold text-white">
                        {state.topic?.words[secret.cell]}
                    </p>
                    <p className="text-sm text-gray-300">Insinúala sin regalarla.</p>
                </div>
            )}
        </SecretCard>
    );
}

function PickPhone({ seat, state, send }: PhaseProps) {
    const [picked, setPicked] = useState<number | null>(null);
    const mine = state.picker === seat;
    return (
        <>
            <Heading
                eyebrow={`Ronda ${state.hand}`}
                title={mine ? 'Elige el tema' : `${nameOf(state, state.picker)} elige el tema`}
            >
                {mine ? 'Que os suene a todos.' : 'Se admiten sobornos.'}
            </Heading>
            <div className="flex w-full flex-col gap-3">
                {state.offers.map(({ theme, sample }, choice) => (
                    <button
                        key={theme}
                        type="button"
                        disabled={!mine || picked !== null}
                        onClick={() => {
                            setPicked(choice);
                            feedback('lock');
                            send({ nonce: state.nonce, choice });
                        }}
                        className={ClassnameHelper.join(
                            'flex w-full flex-col gap-1 rounded-2xl px-5 py-6 text-center ring-1 ring-inset transition enabled:hover:bg-white/10 short:py-5',
                            picked === choice ? acc.highlight : 'bg-white/5 ring-white/15',
                            FOCUS_RING,
                        )}
                    >
                        <span className="text-xl font-extrabold text-white">{theme}</span>
                        <span className="text-sm text-gray-400">{sample}…</span>
                    </button>
                ))}
            </div>
            {state.hand > 1 && <Score state={state} me={seat} />}
        </>
    );
}

function CluesPhone({ seat, state, send, card }: PhaseProps & { card: ReactNode }) {
    const [said, setSaid] = useState(false);
    const { topic } = state;
    if (!topic) return null;

    if (state.clueMode === 'typed') {
        return (
            <>
                <Heading eyebrow={topic.theme} title="Escribe una palabra" />
                <Board topic={topic} size="phone" />
                {card}
                <WordForm seat={seat} state={state} send={send} topic={topic} />
            </>
        );
    }

    const speaker = speakingSeat(state);
    const mine = speaker === seat;
    const next = state.order[state.spoken + 1];
    return (
        <>
            <Heading
                eyebrow={topic.theme}
                title={mine ? '¡Te toca! Di una palabra' : `Habla ${nameOf(state, speaker)}`}
            />
            <Board topic={topic} size="phone" />
            {card}
            {mine ? (
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    fullWidth
                    isDisabled={said}
                    onPress={() => {
                        setSaid(true);
                        feedback('lock');
                        send({ nonce: state.nonce, said: true });
                    }}
                >
                    {said ? 'Pasando el turno…' : 'Ya la he dicho'}
                </Button>
            ) : (
                <p className="text-sm text-gray-400">
                    {next === undefined
                        ? 'Después, a votar.'
                        : next === seat
                          ? 'Después vas tú: ve pensando.'
                          : `Después, ${nameOf(state, next)}.`}
                </p>
            )}
        </>
    );
}

function WordForm({ seat, state, send, topic }: PhaseProps & { topic: Topic }) {
    const [draft, setDraft] = useState('');
    const [sent, setSent] = useState(false);
    const word = cleanWord(draft, topic.words);

    if (sent || state.ready.includes(seat)) {
        const count = state.ready.length;
        return (
            <p role="status" className="text-sm text-gray-300">
                Enviada. {count} de {state.players.length} palabras listas.
            </p>
        );
    }
    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (word === null) return;
        setSent(true);
        feedback('lock');
        send({ nonce: state.nonce, word });
    };
    return (
        <form onSubmit={onSubmit} className="flex w-full flex-col gap-1">
            <div className="flex w-full items-center gap-2">
                <TextInput
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={MAX_CLUE_LENGTH}
                    placeholder="Tu palabra"
                    aria-label="Tu palabra"
                    autoComplete="off"
                    enterKeyHint="send"
                />
                <Button
                    type="submit"
                    variant="accent"
                    accentClass={acc.solidButton}
                    className="shrink-0"
                    isDisabled={word === null}
                >
                    Enviar
                </Button>
            </div>
            {draft.trim() !== '' && word === null && (
                <p role="status" className="text-sm text-amber-300">
                    Esa ya está en el tablero. Busca otra.
                </p>
            )}
        </form>
    );
}

type VoteTab = 'vote' | 'board';

function VotePhone({ seat, state, send, card }: PhaseProps & { card: ReactNode }) {
    const [tab, setTab] = useState<VoteTab>('vote');
    const [vote, setVote] = useState<number | null>(null);
    // Null until this phone says otherwise: after a reload the host still has the vote.
    const [sent, setSent] = useState<boolean | null>(null);
    const locked = sent ?? state.ready.includes(seat);

    const cast = () => {
        if (!locked && vote === null) return;
        setSent(!locked);
        feedback(locked ? 'tap' : 'lock');
        send({ nonce: state.nonce, vote: locked ? null : vote });
    };

    return (
        <>
            <Heading
                eyebrow={state.topic?.theme}
                title="¿Quién es el camaleón?"
                aside={<VoteClock state={state} />}
            />
            <Segmented<VoteTab>
                aria-label="Qué ver"
                options={[
                    { value: 'vote', label: 'Votar' },
                    { value: 'board', label: 'Tablero y carta' },
                ]}
                value={tab}
                onChange={setTab}
                accentClass={acc.solidButton}
            />
            {tab === 'board' ? (
                <>
                    {state.topic && <Board topic={state.topic} size="phone" />}
                    {card}
                </>
            ) : (
                <>
                    <PickPlayer
                        aria-label="¿Quién es el camaleón?"
                        players={state.players.map((player) => ({
                            seat: player.seat,
                            name: state.words[player.seat]
                                ? `${player.name}: «${state.words[player.seat]}»`
                                : player.name,
                        }))}
                        value={vote}
                        onChange={setVote}
                        disabledSeats={[seat]}
                        isDisabled={locked}
                        accentClass={acc.solidButton}
                    />
                    <Button
                        variant={locked ? 'secondary' : 'accent'}
                        accentClass={acc.solidButton}
                        fullWidth
                        isDisabled={!locked && vote === null}
                        onPress={cast}
                    >
                        {locked
                            ? 'Cambiar mi voto'
                            : vote === null
                              ? 'Señala a alguien'
                              : `Votar a ${nameOf(state, vote)}`}
                    </Button>
                    <p className="text-sm text-gray-400">
                        {locked
                            ? `Han votado ${state.ready.length} de ${state.players.length}.`
                            : 'Si hay empate arriba, se libra.'}
                    </p>
                </>
            )}
        </>
    );
}

function GuessPhone({ seat, state, send }: PhaseProps) {
    const [cell, setCell] = useState<number | null>(null);
    const [sent, setSent] = useState(false);
    if (state.chameleon !== seat) return <LastShot state={state} size="phone" me={seat} />;

    const picked = cell ?? state.pointing;
    return (
        <LastShot
            state={state}
            size="phone"
            me={seat}
            picked={picked}
            onPick={
                sent
                    ? undefined
                    : (next) => {
                          setCell(next);
                          feedback('tap');
                          send({ nonce: state.nonce, cell: next, sure: false });
                      }
            }
        >
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                fullWidth
                isDisabled={sent || picked === null}
                onPress={() => {
                    if (picked === null) return;
                    setSent(true);
                    feedback('lock');
                    send({ nonce: state.nonce, cell: picked, sure: true });
                }}
            >
                {picked === null ? 'Toca una palabra' : `Es «${state.topic?.words[picked]}»`}
            </Button>
        </LastShot>
    );
}

function FinalPhone({
    seat,
    state,
    controls,
}: {
    seat: number;
    state: CamaleonState;
    controls?: ReactNode;
}) {
    const board = standings(state);
    const mine = board.find((line) => line.seat === seat);
    const winners = board.filter((line) => line.rank === 1);
    const won = mine?.rank === 1;
    useCue(won ? 'success' : 'fail', true, 'final');
    return (
        <PhoneStage>
            <RankCard
                rank={mine && mine.score > 0 ? mine.rank : 0}
                fallbackEmoji={camaleonManifest.emoji}
                accent={acc}
                title={won && winners.length > 1 ? '¡Empate en lo más alto!' : undefined}
                caption={mine && pointsLabel(mine.score)}
                hint={
                    won
                        ? 'A ti no te la cuela nadie.'
                        : `Gana ${listNames(winners.map((line) => line.name))} con ${pointsLabel(winners[0]?.score ?? 0)}.`
                }
            />
            <Score state={state} me={seat} />
            {controls}
        </PhoneStage>
    );
}
