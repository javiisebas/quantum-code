'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button } from '@/platform/ui/Button';
import { Chip } from '@/platform/ui/Chip';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { RankCard } from '@/platform/ui/Podium';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { useTimeUp } from '../_shared/live/use-time-up';
import { hitsLabel, listNames, pointsLabel } from '../_shared/text';
import {
    applyMarks,
    bestDescribers,
    Buzz,
    countOf,
    currentCard,
    lastResolved,
    Mark,
    otherTeam,
    Outcome,
    outcomeOf,
    outcomesOf,
    passesLeft,
    PhoneInput,
    playAt,
    pointsOf,
    SinDecirloState,
    TurnSecret,
    winnerOf,
} from './domain';
import { acc, BUZZ_BUTTON, OUTCOME_LOOK, signed, TEAM_LOOK } from './look';
import { SIN_DECIRLO_ID, sinDecirloManifest } from './manifest';
import { CardFace, Clock, Score, TurnLabel, TurnReview, TurnTally } from './parts';
import { useClockCues, useCueOnIncrease } from './use-turn-cues';

/** A tap this soon after the card changed was aimed at the one before it. */
const SETTLE_MS = 500;

/** Sin decirlo phone: join + name, then this player's live view of the turn. */
export function SinDecirloPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={SIN_DECIRLO_ID} code={code}>
            {(session) => <SinDecirloPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

/** The describer and the other team see the cards. The describer's own team never does. */
const seesCards = (state: SinDecirloState, seat: number): boolean =>
    state.describer.seat === seat || state.teams[seat] === otherTeam(state.activeTeam);

function SinDecirloPhone(session: Session) {
    const { code, seat, seatToken } = session;
    const state = useGameState<SinDecirloState>({ game: SIN_DECIRLO_ID, code });
    const secret = usePrivateState<TurnSecret>({
        game: SIN_DECIRLO_ID,
        code,
        round: state?.secretRound ?? 0,
        seat,
        seatToken,
        active:
            !!state &&
            (state.phase === 'ready' || state.phase === 'play') &&
            seesCards(state, seat),
    });

    if (!state) return <LiveWaiting name={session.name} emoji={sinDecirloManifest.emoji} />;
    return <SinDecirloPhoneView {...session} state={state} secret={secret} />;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function SinDecirloPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    secret,
    onReview,
    controls,
}: Session & {
    state: SinDecirloState;
    secret: TurnSecret | null;
    /** Corrects the turn on the spot, when this device is also running the game. */
    onReview?: (outcomes: Outcome[]) => void;
    /** The host's buttons, for the same case. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: SIN_DECIRLO_ID,
        code,
        seat,
        seatToken,
    });
    const send = (value: PhoneInput) => submit(state.inputRound, value);

    const inGame = state.players.some((player) => player.seat === seat);
    const describing = state.describer.seat === seat;
    useCue('turn', inGame && describing && state.phase === 'ready', state.nonce);

    if (!inGame) return <LateJoinCard name={name} />;
    if (state.phase === 'setup') {
        return <LiveWaiting name={name} emoji={sinDecirloManifest.emoji} />;
    }
    if (state.phase === 'final') {
        return <FinalPhone seat={seat} state={state} controls={controls} />;
    }

    // The cards of the turn before may still be on their way out.
    const current = secret?.nonce === state.nonce ? secret : null;
    const view = { seat, state, secret: current, onSend: send };

    return (
        <PhoneStage className="gap-4 short:gap-3">
            {state.phase === 'review' ? (
                describing && !onReview ? (
                    <DescriberReview key={state.nonce} {...view} />
                ) : (
                    <TurnReview state={state} onChange={onReview} />
                )
            ) : state.phase === 'ready' ? (
                <ReadyPhone key={state.nonce} {...view} />
            ) : describing ? (
                <DescriberPlay key={state.nonce} {...view} />
            ) : seesCards(state, seat) ? (
                <RivalPlay key={state.nonce} {...view} />
            ) : (
                <TeamPlay state={state} />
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

interface ViewProps {
    seat: number;
    state: SinDecirloState;
    secret: TurnSecret | null;
    onSend: (value: PhoneInput) => void;
}

function ReadyPhone({ seat, state, secret, onSend }: ViewProps) {
    const [gone, setGone] = useState(false);
    const myTeam = state.teams[seat];
    const { name } = state.describer;

    if (state.describer.seat !== seat) {
        const guessing = myTeam === state.activeTeam;
        return (
            <>
                <TurnLabel state={state} />
                <span aria-hidden="true" className="text-6xl">
                    {guessing ? '👂' : '🕵️'}
                </span>
                <p className="text-balance text-3xl font-extrabold text-white">
                    {guessing ? `Adivina lo que describa ${name}` : `Vigila a ${name}`}
                </p>
                <p className="text-balance text-gray-300">
                    {guessing
                        ? 'Di en voz alta todo lo que se te ocurra. Fallar no resta.'
                        : 'Verás su carta. Si dice una prohibida, pulsa «¡Alto!».'}
                </p>
                <Score state={state} myTeam={myTeam} />
            </>
        );
    }
    return (
        <>
            <Eyebrow className={TEAM_LOOK[state.activeTeam].text}>Te toca describir</Eyebrow>
            <span aria-hidden="true" className="text-6xl">
                🤐
            </span>
            <p className="text-balance text-2xl font-extrabold text-white">
                Que tu equipo diga la palabra sin que la digas tú
            </p>
            <p className="text-balance text-gray-300">
                Ni las prohibidas, ni gestos, ni traducciones. El otro equipo te vigila.
            </p>
            <Button
                variant="accent"
                size="hero"
                accentClass={acc.solidButton}
                fullWidth
                // The clock must not run before the cards are here.
                isDisabled={!secret || gone}
                onPress={() => {
                    setGone(true);
                    feedback('lock');
                    onSend({ kind: 'go', nonce: state.nonce });
                }}
            >
                {!secret ? 'Barajando…' : gone ? '¡Allá va!' : '¡Empezar!'}
            </Button>
            <Score state={state} myTeam={myTeam} />
        </>
    );
}

/** The clock and what the turn is worth so far, above the card. */
function PlayHeader({ state, outcomes }: { state: SinDecirloState; outcomes: Outcome[] }) {
    const team = TEAM_LOOK[state.activeTeam];
    return (
        <div className="flex w-full items-center justify-between gap-3">
            <Clock state={state} />
            <Chip className={`text-sm ${team.chip}`}>
                {team.name}{' '}
                <span className="font-bold tabular-nums text-white">
                    {signed(pointsOf(outcomes))}
                </span>
            </Chip>
        </div>
    );
}

function DescriberPlay({ state, secret, onSend }: ViewProps) {
    // This phone is the one that knows what it has marked; after a reload, the room remembers.
    const [mine, setMine] = useState<{ marks: (Mark | null)[]; pardons: number[] }>(() => ({
        marks: state.plays.map((play) => play.mark),
        pardons: [],
    }));
    const cards = secret?.cards ?? [];
    const plays = applyMarks(state.plays, mine, { cards: cards.length, passes: state.passes });
    const current = currentCard(plays);
    const outcomes = outcomesOf(plays);
    const card = cards[current];
    const timeUp = useTimeUp(state.endsAt);
    useClockCues(state.endsAt);
    useCueOnIncrease(countOf(outcomes, 'buzz'), 'fail');

    const shownAt = useRef(0);
    useEffect(() => {
        shownAt.current = performance.now();
    }, [current]);

    const update = (next: typeof mine) => {
        setMine(next);
        onSend({ kind: 'marks', nonce: state.nonce, ...next });
    };
    const setMark = (target: number, mark: Mark | null) =>
        update({
            ...mine,
            marks: Array.from({ length: Math.max(mine.marks.length, target + 1) }, (_, index) =>
                index === target ? mark : (mine.marks[index] ?? null),
            ),
        });
    const answer = (mark: Mark) => {
        if (timeUp || performance.now() - shownAt.current < SETTLE_MS) return;
        feedback(mark === 'hit' ? 'lock' : 'tap');
        setMark(current, mark);
    };

    const last = lastResolved(plays);
    const lastPlay = playAt(plays, last);
    const lastOutcome = outcomeOf(lastPlay);
    const undo = () => {
        feedback('tap');
        if (!lastPlay.buzzed) {
            setMark(last, null);
            return;
        }
        update({
            ...mine,
            pardons: Array.from({ length: Math.max(mine.pardons.length, last + 1) }, (_, index) =>
                index === last ? lastPlay.pardons + 1 : (mine.pardons[index] ?? 0),
            ),
        });
    };

    const left = passesLeft(plays, state.passes);
    return (
        <>
            <PlayHeader state={state} outcomes={outcomes} />
            {card ? (
                <CardFace card={card} index={current} />
            ) : (
                <p className="py-10 text-xl font-bold text-white">
                    {secret ? 'Buscando más cartas…' : 'Buscando tus cartas…'}
                </p>
            )}
            <div className="grid w-full grid-cols-[2fr_3fr] gap-3">
                <Button
                    variant="secondary"
                    size="hero"
                    className="px-2 text-xl"
                    isDisabled={!card || timeUp || left === 0}
                    onPress={() => answer('pass')}
                >
                    {left === null ? 'Pasar' : `Pasar (${left})`}
                </Button>
                <Button
                    variant="accent"
                    size="hero"
                    accentClass={acc.solidButton}
                    className="px-2 text-2xl"
                    isDisabled={!card || timeUp}
                    onPress={() => answer('hit')}
                >
                    {timeUp ? '¡Tiempo!' : '¡Acertada!'}
                </Button>
            </div>
            {/* Always there, so that nothing moves under the thumbs. */}
            <div className="flex min-h-11 w-full items-center justify-between gap-3">
                {lastOutcome && cards[last] && (
                    <>
                        <Chip className={`min-w-0 text-sm ${OUTCOME_LOOK[lastOutcome].chip}`}>
                            <span aria-hidden="true">{OUTCOME_LOOK[lastOutcome].mark}</span>
                            <span className="sr-only">{OUTCOME_LOOK[lastOutcome].label}:</span>
                            <span className="truncate">{cards[last].word}</span>
                            {lastOutcome === 'buzz' && <span>−1</span>}
                        </Chip>
                        <Button
                            variant="secondary"
                            size="md"
                            className="shrink-0"
                            isDisabled={timeUp}
                            onPress={undo}
                        >
                            {lastOutcome === 'buzz' ? '¡No la he dicho!' : 'Deshacer'}
                        </Button>
                    </>
                )}
            </div>
        </>
    );
}

function RivalPlay({ state, secret, onSend }: ViewProps) {
    const [buzzes, setBuzzes] = useState<Buzz[]>([]);
    const current = currentCard(state.plays);
    const card = secret?.cards[current];
    const outcomes = outcomesOf(state.plays);
    const timeUp = useTimeUp(state.endsAt);

    const shown = useRef({ card: current, before: current, at: 0 });
    useEffect(() => {
        shown.current = { card: current, before: shown.current.card, at: performance.now() };
    }, [current]);

    const { pardons } = playAt(state.plays, current);
    const pressed = buzzes.some((buzz) => buzz.card === current && buzz.attempt === pardons);
    const buzz = () => {
        const { before, at } = shown.current;
        const late = before < current && performance.now() - at < SETTLE_MS;
        const target = late ? before : current;
        const play = playAt(state.plays, target);
        // Somebody on this team was faster: one slip costs one point.
        if (play.buzzed) return;
        const next = [...buzzes, { card: target, attempt: play.pardons }];
        setBuzzes(next);
        feedback('boom');
        onSend({ kind: 'buzz', nonce: state.nonce, buzzes: next });
    };

    const last = lastResolved(state.plays);
    const buzzed = playAt(state.plays, last).buzzed ? secret?.cards[last]?.word : undefined;
    return (
        <>
            <PlayHeader state={state} outcomes={outcomes} />
            {card ? (
                <CardFace card={card} index={current} />
            ) : (
                <p className="py-10 text-xl font-bold text-white">
                    {secret ? 'Buscando más cartas…' : 'Buscando su carta…'}
                </p>
            )}
            <Button
                variant="accent"
                size="hero"
                accentClass={BUZZ_BUTTON}
                fullWidth
                isDisabled={!card || timeUp || pressed}
                onPress={buzz}
            >
                {timeUp ? '¡Tiempo!' : '¡Alto!'}
            </Button>
            <p role="status" className="min-h-5 text-sm text-gray-400">
                {buzzed
                    ? `¡Alto! en «${buzzed}»: un punto menos para ellos.`
                    : `Púlsalo si ${state.describer.name} dice una de estas.`}
            </p>
        </>
    );
}

function TeamPlay({ state }: { state: SinDecirloState }) {
    return (
        <>
            <TurnLabel state={state} />
            <Clock state={state} size="lg" />
            <TurnTally state={state} />
            <p className="text-balance text-lg font-semibold text-gray-300">
                Escucha a {state.describer.name} y suelta todo lo que se te ocurra
            </p>
            <Score state={state} myTeam={state.activeTeam} />
        </>
    );
}

/** The describer counts their own turn: with a TV nobody has to get up to go on. */
function DescriberReview({ state, onSend }: ViewProps) {
    const [sent, setSent] = useState<{ rev: number; outcomes: Outcome[] } | null>(null);
    const [done, setDone] = useState(false);
    const outcomes =
        sent && sent.rev > state.reviewRev
            ? sent.outcomes
            : state.review.map(({ outcome }) => outcome);
    const push = (next: Outcome[], confirmed: boolean) => {
        const rev = Math.max(state.reviewRev, sent?.rev ?? 0) + 1;
        setSent({ rev, outcomes: next });
        onSend({
            kind: 'review',
            nonce: state.nonce,
            rev,
            outcomes: next,
            done: confirmed,
        });
    };
    return (
        <>
            <TurnReview
                state={state}
                outcomes={outcomes}
                onChange={(next) => {
                    if (done) return;
                    feedback('tap');
                    push(next, false);
                }}
            />
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                className="w-full max-w-xs shrink-0"
                isDisabled={done}
                onPress={() => {
                    setDone(true);
                    push(outcomes, true);
                }}
            >
                {done ? 'Apuntando…' : 'Está bien, seguimos'}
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
    state: SinDecirloState;
    controls?: ReactNode;
}) {
    const myTeam = state.teams[seat];
    const winner = winnerOf(state.scores);
    const best = bestDescribers(state);
    const mine = state.scores[myTeam];
    const won = winner === myTeam;
    useCue(won || (winner === null && mine > 0) ? 'success' : 'fail', true, 'final');
    return (
        <PhoneStage>
            <RankCard
                rank={mine === 0 ? 0 : winner === null || won ? 1 : 2}
                fallbackEmoji={sinDecirloManifest.emoji}
                accent={acc}
                title={winner === null ? '¡Empate!' : won ? '¡Habéis ganado!' : 'Otra vez será'}
                caption={pointsLabel(mine)}
                hint={
                    best
                        ? `Pico de oro: ${listNames(best.names)}, ${hitsLabel(best.hits)}.`
                        : 'Ni una palabra. Esto pide revancha.'
                }
            />
            <Score state={state} myTeam={myTeam} />
            {controls}
        </PhoneStage>
    );
}
