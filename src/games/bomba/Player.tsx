'use client';

import { feedback } from '@/platform/feedback';
import { useSubmitInput } from '@/platform/room/use-live-room';
import { Button } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { RankCard } from '@/platform/ui/Podium';
import { ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import {
    BombaState,
    isAway,
    isOut,
    LOCK_MS,
    losersOf,
    nameOf,
    passesUntil,
    PhoneInput,
    standings,
    tempoOf,
    VETO_MS,
    vetoersOf,
    vetoesNeeded,
    winnersOf,
} from './domain';
import { acc, loserLine, markOf, resultLabel, winnerLine } from './look';
import { BOMBA_ID, bombaManifest } from './manifest';
import { Bomb, Boom, Crew, PromptBlock, Ready } from './parts';
import { useElapsed } from './use-deadline';
import { useTicking } from './use-ticking';

/** La Bomba phone: join + name, then this player's live view of the round. */
export function BombaPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={BOMBA_ID} code={code}>
            {(session) => <BombaPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function BombaPhone(session: Session) {
    const state = useGameState<BombaState>({ game: BOMBA_ID, code: session.code });
    if (!state) return <LiveWaiting name={session.name} emoji={bombaManifest.emoji} />;
    return <BombaPhoneView {...session} state={state} />;
}

/** One player's screen. The host's own device renders this too when the host plays. */
export function BombaPhoneView({
    code,
    seat,
    seatToken,
    name,
    state,
    controls,
}: Session & {
    state: BombaState;
    /** The host's buttons, when this device is also running the game. */
    controls?: ReactNode;
}) {
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: BOMBA_ID,
        code,
        seat,
        seatToken,
    });
    const { phase, nonce, pass, holder } = state;
    const send = (kind: PhoneInput['kind']) => submit(state.inputRound, { nonce, pass, kind });

    const inGame = state.players.some((player) => player.seat === seat);
    const holding = phase === 'playing' && holder === seat;
    useCue('turn', holding, pass);
    useTicking(holding, state.heldSince, tempoOf(nonce, pass));
    // Only the phone that had the bomb goes off: ten at once would be a choir, not a bang.
    useCue('boom', phase === 'boom' && holder === seat, nonce);

    if (!inGame) return <LateJoinCard name={name} />;
    if (phase === 'final') return <FinalPhone seat={seat} state={state} controls={controls} />;

    return (
        <PhoneStage>
            {isAway(state, seat) ? (
                <AwayPhone onBack={() => send('back')} />
            ) : phase === 'ready' ? (
                <>
                    <Ready state={state} me={seat} />
                    <Crew state={state} me={seat} />
                </>
            ) : phase === 'boom' ? (
                <>
                    <Boom state={state} me={seat} />
                    <VetoButton state={state} seat={seat} onVeto={() => send('veto')} />
                </>
            ) : holding ? (
                <HolderPhone
                    state={state}
                    seat={seat}
                    onPass={() => send('pass')}
                    onVeto={() => send('veto')}
                />
            ) : (
                <WaitingPhone state={state} seat={seat} onVeto={() => send('veto')} />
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

/** The bomb is here: what to say and one enormous button to get rid of it. */
function HolderPhone({
    state,
    seat,
    onPass,
    onVeto,
}: {
    state: BombaState;
    seat: number;
    onPass: () => void;
    onVeto: () => void;
}) {
    const unlocked = useElapsed(state.heldSince, LOCK_MS);
    const [passed, setPassed] = useState<number | null>(null);
    const sent = passed === state.pass;
    const pass = () => {
        setPassed(state.pass);
        feedback('lock');
        onPass();
    };
    return (
        <>
            <Eyebrow className={acc.text}>
                {state.refused ? '¡No ha colado! Di otra cosa' : '¡La tienes tú!'}
            </Eyebrow>
            {state.prompt && <PromptBlock prompt={state.prompt} />}
            <Bomb state={state} className="text-8xl short:text-7xl" />
            <VetoButton state={state} seat={seat} onVeto={onVeto} />
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                size="hero"
                fullWidth
                className="shrink-0"
                isDisabled={!unlocked || sent}
                onPress={pass}
            >
                {sent ? '¡Pasada!' : unlocked ? '¡Pasar!' : 'Dilo ya…'}
            </Button>
        </>
    );
}

/** What matters most right now to somebody who does not have the bomb. */
const waitingLine = (state: BombaState, seat: number): string => {
    const needed = vetoesNeeded(state, state.passedBy);
    if (state.passedBy === seat && state.vetoes > 0 && needed !== null) {
        return `Dicen que lo tuyo no vale: ${state.vetoes} de ${needed}`;
    }
    if (state.refused) return 'La mesa ha dicho que no. Tiene que decir otra cosa.';
    if (isOut(state, seat)) {
        return state.rules.veto
            ? 'Estás fuera, pero sigues siendo juez. Sin piedad.'
            : 'Estás fuera. Ahora, a disfrutar del sufrimiento ajeno.';
    }
    const turns = passesUntil(state, state.holder, seat);
    return turns === 1
        ? '¡Vas después! Ten algo preparado.'
        : `Te llega en ${turns} pases. Ve pensando.`;
};

/** Somebody else has it. There is always something to do: judge, or get an answer ready. */
function WaitingPhone({
    state,
    seat,
    onVeto,
}: {
    state: BombaState;
    seat: number;
    onVeto: () => void;
}) {
    const mark = isOut(state, seat) ? undefined : markOf(state, seat);
    return (
        <>
            <div className="flex w-full flex-col items-center gap-2">
                <Bomb state={state} className="text-5xl" />
                <Eyebrow className={acc.text}>La tiene</Eyebrow>
                <p className="max-w-full text-balance break-words text-4xl font-extrabold text-white short:text-3xl">
                    {nameOf(state, state.holder)}
                </p>
            </div>
            {state.prompt && <PromptBlock prompt={state.prompt} />}
            <p className="text-balance text-sm text-gray-300">{waitingLine(state, seat)}</p>
            {mark && (
                <p className="text-sm font-semibold text-white">
                    <span className="sr-only">Llevas </span>
                    {mark}
                </p>
            )}
            <VetoButton state={state} seat={seat} onVeto={onVeto} />
        </>
    );
}

/** Send the last answer back. Its place is kept when it is not there, so nothing moves. */
function VetoButton({
    state,
    seat,
    onVeto,
}: {
    state: BombaState;
    seat: number;
    onVeto: () => void;
}) {
    const closed = useElapsed(state.heldSince, VETO_MS);
    const [voted, setVoted] = useState<number | null>(null);
    const { passedBy, pass, vetoes } = state;
    const needed = vetoesNeeded(state, passedBy);
    if (!state.rules.veto) return null;

    const canVote = vetoersOf(state, passedBy).some((player) => player.seat === seat);
    const done = voted === pass;
    return (
        <div className="min-h-12 w-full shrink-0">
            {!closed && canVote && passedBy !== null && needed !== null && (
                <Button
                    variant="secondary"
                    fullWidth
                    isDisabled={done}
                    onPress={() => {
                        setVoted(pass);
                        feedback('tap');
                        onVeto();
                    }}
                >
                    {done
                        ? `No vale: ${Math.max(1, vetoes)} de ${needed}`
                        : `No vale lo de ${nameOf(state, passedBy)}`}
                </Button>
            )}
        </div>
    );
}

/** The host has gone round this player. One tap and they are back in the circle. */
function AwayPhone({ onBack }: { onBack: () => void }) {
    const [sent, setSent] = useState(false);
    return (
        <>
            <div className="flex flex-col gap-2">
                <h2 className="text-2xl font-extrabold text-white">¿Sigues ahí?</h2>
                <p className="text-balance text-sm text-gray-300">
                    La bomba te estaba esperando y han seguido sin ti.
                </p>
            </div>
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                size="hero"
                fullWidth
                isDisabled={sent}
                onPress={() => {
                    setSent(true);
                    feedback('tap');
                    onBack();
                }}
            >
                {sent ? 'Volviendo…' : '¡He vuelto!'}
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
    state: BombaState;
    controls?: ReactNode;
}) {
    const board = standings(state);
    const mine = board.find((line) => line.seat === seat);
    const won = winnersOf(board).some((line) => line.seat === seat);
    const lost = losersOf(board).some((line) => line.seat === seat);
    useCue(won ? 'success' : 'fail', won || lost, 'final');
    return (
        <PhoneStage>
            <RankCard
                rank={won ? 1 : Math.max(2, mine?.place ?? 0)}
                fallbackEmoji="💣"
                accent={acc}
                title={lost ? 'Hueles a chamusquina' : undefined}
                caption={mine && resultLabel(state, mine)}
                hint={
                    <>
                        {winnerLine(board, state.nonce)} {loserLine(board, state.nonce)}
                    </>
                }
            />
            {controls}
        </PhoneStage>
    );
}
