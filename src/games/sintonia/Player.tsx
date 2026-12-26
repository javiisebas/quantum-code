'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { RankCard } from '@/platform/ui/Podium';
import { TextInput } from '@/platform/ui/TextInput';
import { ClassnameHelper } from '@/platform/util/classnames';
import { FormEvent, ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { useTimeUp } from '../_shared/live/use-time-up';
import { listNames, pointsLabel } from '../_shared/text';
import { Dial, Needle, Poles } from './Dial';
import {
    guessersOf,
    MAX_CLUE_LENGTH,
    otherTeam,
    PhoneInput,
    PsychicSecret,
    rankOf,
    Side,
    SintoniaState,
    standings,
    teamMembers,
} from './domain';
import { acc, NEEDLE, NEEDLE_OTHER, TEAM_LOOK } from './look';
import { SINTONIA_ID, sintoniaManifest } from './manifest';
import { Answers, ClueLine, leaders, Reveal, Score, TurnLabel } from './parts';
import { recallNeedle, rememberNeedle } from './remembered';

/** Sintonía phone: join + name, then this player's live view of the turn. */
export function SintoniaPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={SINTONIA_ID} code={code}>
            {(session) => <SintoniaPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function SintoniaPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<SintoniaState>({ game: SINTONIA_ID, code });
    // The psychic's cards and target come over the per-seat private channel, never in the public
    // state. Called unconditionally and gated by `active`, so only the psychic's phone polls.
    const secret = usePrivateState<PsychicSecret>({
        game: SINTONIA_ID,
        code,
        round: state?.secretRound ?? 0,
        seat,
        seatToken,
        active:
            !!state &&
            state.psychic.seat === seat &&
            (state.phase === 'clue' || state.phase === 'guess' || state.phase === 'bet'),
    });

    if (!state) return <LiveWaiting name={session.name} emoji={sintoniaManifest.emoji} />;
    return <SintoniaPhoneView {...session} state={state} secret={secret} />;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function SintoniaPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    controls,
}: Session & {
    state: SintoniaState;
    secret: PsychicSecret | null;
    /** The host's button, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: SINTONIA_ID,
        code,
        seat,
        seatToken,
    });
    const send = (value: PhoneInput) => submit(state.inputRound, value);

    const inGame = state.players.some((player) => player.seat === seat);
    const isPsychic = state.psychic.seat === seat;
    const isMyTurn =
        inGame &&
        ((state.phase === 'clue' && isPsychic) ||
            (state.phase === 'guess' && guessersOf(state).some((p) => p.seat === seat)) ||
            (state.phase === 'bet' && state.teams[seat] === otherTeam(state.activeTeam)));
    useCue('turn', isMyTurn, `${state.nonce}-${state.phase}`);

    if (!inGame) return <LateJoinCard name={name} />;

    if (state.phase === 'setup') return <LiveWaiting name={name} emoji={sintoniaManifest.emoji} />;

    if (state.phase === 'final')
        return <FinalPhone seat={seat} state={state} controls={controls} />;

    // A secret from the previous turn may still be on its way out: never show a stale target.
    const current = secret?.nonce === state.nonce ? secret : null;

    return (
        <PhoneStage>
            {state.phase === 'reveal' ? (
                <Reveal key={state.nonce} state={state} me={seat} />
            ) : isPsychic ? (
                <PsychicPhone key={state.nonce} state={state} secret={current} onClue={send} />
            ) : (
                <GuesserPhone key={state.nonce} seat={seat} state={state} onSend={send} />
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

function PsychicPhone({
    state,
    secret,
    onClue,
}: {
    state: SintoniaState;
    secret: PsychicSecret | null;
    onClue: (value: PhoneInput) => void;
}) {
    const [card, setCard] = useState<0 | 1 | null>(null);
    const [draft, setDraft] = useState('');
    const [sent, setSent] = useState(false);

    if (!secret) {
        return (
            <>
                <Eyebrow className={acc.text}>Eres el psíquico 🔮</Eyebrow>
                <p className="text-sm text-gray-300">Barajando…</p>
            </>
        );
    }

    if (state.phase !== 'clue') {
        // Clue given. From here the psychic knows everything and must show nothing.
        return (
            <>
                <Eyebrow className={acc.text}>Cara de póker 🤫</Eyebrow>
                <ClueLine state={state} />
                {state.spectrum && (
                    <Dial
                        spectrum={state.spectrum}
                        target={secret.target}
                        needles={
                            state.teamDial === null
                                ? []
                                : [{ id: 'team', value: state.teamDial, color: NEEDLE }]
                        }
                    />
                )}
                <Answers
                    players={
                        state.phase === 'bet'
                            ? teamMembers(state, otherTeam(state.activeTeam))
                            : guessersOf(state)
                    }
                    ready={state.ready}
                />
            </>
        );
    }

    if (card === null) {
        return (
            <>
                <div className="flex flex-col gap-1">
                    <Eyebrow className={acc.text}>Eres el psíquico 🔮</Eyebrow>
                    <h2 className="text-2xl font-extrabold text-white">Elige una carta</h2>
                </div>
                <div className="flex w-full flex-col gap-3">
                    {secret.options.map((option, index) => (
                        <button
                            key={`${option.left}|${option.right}`}
                            type="button"
                            onClick={() => {
                                feedback('tap');
                                setCard(index === 0 ? 0 : 1);
                            }}
                            className={ClassnameHelper.join(
                                'rounded-2xl bg-white/5 px-5 py-7 ring-1 ring-inset ring-white/15 transition hover:bg-white/10',
                                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60',
                            )}
                        >
                            <Poles spectrum={option} />
                        </button>
                    ))}
                </div>
                <p className="text-sm text-gray-400">Después verás dónde está el blanco.</p>
            </>
        );
    }

    const give = (clue: string) => {
        setSent(true);
        feedback('lock');
        onClue({ nonce: secret.nonce, card, clue });
    };
    const trimmed = draft.trim();
    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (trimmed) give(trimmed);
    };

    return (
        <>
            <Eyebrow className={acc.text}>Que apunten aquí</Eyebrow>
            <Dial spectrum={secret.options[card]} target={secret.target} />
            {sent ? (
                <p className="text-sm text-gray-300">Enviando la pista…</p>
            ) : (
                <form onSubmit={onSubmit} className="flex w-full flex-col gap-3">
                    <TextInput
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        maxLength={MAX_CLUE_LENGTH}
                        placeholder="Tu pista"
                        aria-label="Tu pista"
                        autoComplete="off"
                        enterKeyHint="send"
                    />
                    <Button
                        type="submit"
                        variant="accent"
                        accentClass={acc.solidButton}
                        fullWidth
                        isDisabled={!trimmed}
                    >
                        Dar la pista
                    </Button>
                    <div className="grid grid-cols-2 gap-3">
                        <Button variant="secondary" size="md" onPress={() => setCard(null)}>
                            Otra carta
                        </Button>
                        <Button variant="secondary" size="md" onPress={() => give('')}>
                            La digo en voz alta
                        </Button>
                    </div>
                    <p className="text-xs text-gray-400">
                        Una sola idea. Sin números ni palabras de la carta.
                    </p>
                </form>
            )}
        </>
    );
}

function GuesserPhone({
    seat,
    state,
    onSend,
}: {
    seat: number;
    state: SintoniaState;
    onSend: (value: PhoneInput) => void;
}) {
    const [remembered] = useState(() => recallNeedle(seat, state.nonce));
    const [dial, setDial] = useState(remembered?.dial ?? 50);
    // What was touched here wins; until then, what the host has. A needle this phone had released
    // stays released: the host may still be showing the lock from before.
    const [lockedHere, setLockedHere] = useState<boolean | null>(
        remembered?.locked === false ? false : null,
    );
    const locked = lockedHere ?? state.ready.includes(seat);
    const [voteHere, setVoteHere] = useState<Side | null>(null);
    const vote = voteHere ?? state.votes[seat] ?? null;
    const timeUp = useTimeUp(state.guessEndsAt);

    const isTeams = state.mode === 'teams';
    const plays = !isTeams || state.teams[seat] === state.activeTeam;
    const rivals = otherTeam(state.activeTeam);

    if (state.phase === 'clue') {
        return (
            <>
                <TurnLabel state={state} />
                <span aria-hidden="true" className="text-6xl">
                    🔮
                </span>
                <p className="text-balance text-2xl font-extrabold text-white">
                    {state.psychic.name} está pensando la pista
                </p>
                <p className="text-sm text-gray-400">
                    {plays ? 'Prepárate para apuntar.' : 'Os toca apostar contra su aguja.'}
                </p>
                <Score state={state} me={seat} />
            </>
        );
    }

    if (!state.spectrum) return null;

    if (state.phase === 'bet') {
        const mine = state.teams[seat] === rivals;
        const count = (side: Side) =>
            Object.values(state.votes).filter((other) => other === side).length;
        const voters = teamMembers(state, rivals);
        const tied = state.ready.length === voters.length && count('left') === count('right');
        const cast = (side: Side) => {
            setVoteHere(side);
            feedback('lock');
            onSend({ nonce: state.nonce, side });
        };
        return (
            <>
                <TurnLabel state={state} />
                <ClueLine state={state} />
                <Dial
                    spectrum={state.spectrum}
                    needles={[{ id: 'team', value: state.teamDial ?? 50, color: NEEDLE }]}
                />
                {mine ? (
                    <>
                        <p className="text-lg font-bold text-white">
                            ¿A qué lado de la aguja está el blanco?
                        </p>
                        <div className="grid w-full grid-cols-2 gap-3">
                            {(['left', 'right'] as const).map((side) => (
                                <button
                                    key={side}
                                    type="button"
                                    aria-pressed={vote === side}
                                    onClick={() => cast(side)}
                                    className={ClassnameHelper.join(
                                        'flex min-h-20 flex-col items-center justify-center rounded-2xl text-lg font-bold text-white ring-1 ring-inset transition',
                                        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60',
                                        vote === side
                                            ? 'bg-orange-500/30 ring-2 ring-orange-300'
                                            : 'bg-white/5 ring-white/15 hover:bg-white/10',
                                    )}
                                >
                                    {side === 'left' ? '◀ Izquierda' : 'Derecha ▶'}
                                    <span className="text-xs font-medium text-gray-300">
                                        {count(side) === 1 ? '1 voto' : `${count(side)} votos`}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <p className="text-sm text-gray-400">
                            {tied
                                ? 'Hay empate: poneos de acuerdo.'
                                : 'Si acertáis, 1 punto para vosotros.'}
                        </p>
                    </>
                ) : (
                    <p className="text-sm text-gray-300">
                        {TEAM_LOOK[rivals].name} está apostando a qué lado os habéis quedado.
                    </p>
                )}
            </>
        );
    }

    // --- guess ---

    if (!plays) {
        return (
            <>
                <TurnLabel state={state} />
                <ClueLine state={state} />
                <Dial
                    spectrum={state.spectrum}
                    needles={
                        state.teamDial === null
                            ? []
                            : [{ id: 'team', value: state.teamDial, color: NEEDLE }]
                    }
                />
                <p className="text-sm text-gray-300">
                    Ahora apunta el {TEAM_LOOK[state.activeTeam].name}. Después apostáis vosotros.
                </p>
            </>
        );
    }

    const aim = (value: number, lock: boolean) => {
        const guess = { nonce: state.nonce, dial: value, locked: lock };
        setDial(value);
        setLockedHere(lock);
        rememberNeedle(seat, guess);
        onSend(guess);
    };
    const move = (value: number) => {
        if (value !== dial) aim(value, false);
    };
    const toggle = () => {
        feedback(locked ? 'tap' : 'lock');
        aim(dial, !locked);
    };
    // With one guesser the team's needle IS this one; a ghost of it would only lag behind.
    const showTeam = state.teamDial !== null && guessersOf(state).length > 1;
    const needles: Needle[] = [
        ...(showTeam
            ? [{ id: 'team', value: state.teamDial ?? 50, color: NEEDLE_OTHER, ghost: true }]
            : []),
        { id: 'me', value: dial, color: NEEDLE },
    ];

    return (
        <>
            <TurnLabel state={state} />
            <ClueLine state={state} />
            <Dial
                spectrum={state.spectrum}
                needles={needles}
                value={dial}
                onChange={locked ? undefined : move}
            />
            <Button
                variant={locked ? 'secondary' : 'accent'}
                accentClass={acc.solidButton}
                fullWidth
                onPress={toggle}
            >
                {locked ? 'Cambiar mi aguja' : 'Fijar mi aguja'}
            </Button>
            {locked ? (
                // This phone knows it has locked before the host does: don't leave it waiting.
                <Answers players={guessersOf(state)} ready={[...state.ready, seat]} me={seat} />
            ) : (
                <p className="text-sm text-gray-400">
                    {timeUp
                        ? 'Se acabó el tiempo: fija tu aguja.'
                        : showTeam
                          ? 'Arrastra la aguja. La de puntos es la de tu equipo: la del medio.'
                          : 'Arrastra la aguja hasta donde apunte la pista.'}
                </p>
            )}
        </>
    );
}

function FinalPhone({
    seat,
    state,
    controls,
}: {
    seat: number;
    state: SintoniaState;
    controls?: ReactNode;
}) {
    const board = standings(state);
    const id = state.mode === 'teams' ? state.teams[seat] : seat;
    const rank = rankOf(board, id);
    const top = leaders(board);
    const mine = board.find((line) => line.id === id);
    const scored = (mine?.score ?? 0) > 0;
    const won = rank === 1 && scored;
    useCue(won ? 'success' : 'fail', true, 'final');
    return (
        <PhoneStage>
            <RankCard
                // Without a point there is no place to celebrate, whoever else has none.
                rank={scored ? rank : 0}
                fallbackEmoji={sintoniaManifest.emoji}
                accent={acc}
                title={
                    won && top.length > 1
                        ? '¡Empate en lo más alto!'
                        : scored && !won && state.mode === 'teams'
                          ? 'Otra vez será'
                          : undefined
                }
                caption={mine && pointsLabel(mine.score)}
                hint={
                    won
                        ? '¡Estáis en la misma onda!'
                        : top.length === 0
                          ? 'Nadie ha puntuado. Esto pide revancha.'
                          : `Gana ${listNames(top.map((line) => line.name))} con ${pointsLabel(top[0]?.score ?? 0)}.`
                }
            />
            <Score state={state} me={seat} />
            {controls}
        </PhoneStage>
    );
}
