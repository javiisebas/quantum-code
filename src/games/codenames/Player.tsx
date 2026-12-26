'use client';

import { feedback } from '@/platform/feedback';
import { usePrivateState, useSubmitInput } from '@/platform/room/use-live-room';
import { Button } from '@/platform/ui/Button';
import { Chip } from '@/platform/ui/Chip';
import { Countdown } from '@/platform/ui/Countdown';
import { Stepper } from '@/platform/ui/Stepper';
import { TextInput } from '@/platform/ui/TextInput';
import { ClassnameHelper } from '@/platform/util/classnames';
import { FormEvent, ReactNode, useState } from 'react';
import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { LateJoinCard, LiveWaiting, PhoneStage } from '../_shared/live/PhoneStage';
import { useCue } from '../_shared/live/use-cue';
import { useGameState } from '../_shared/live/use-game-state';
import { Tile, TileGrid } from './cards';
import {
    CardColor,
    clueProblem,
    CodenamesState,
    MAX_CLUE_LENGTH,
    MAX_CLUE_NUMBER,
    otherTeam,
    PhoneInput,
    SpySecret,
    Team,
    TEAMS,
} from './domain';
import { endingLine, guessesLabel, lastLine, nameOf, TEAM_LOOK } from './look';
import { CODENAMES_ID, codenamesManifest } from './manifest';

/** Código Secreto phone: the map for the two spymasters, the words to point at for the rest. */
export function CodenamesPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={CODENAMES_ID} code={code}>
            {(session) => <CodenamesPhone {...session} />}
        </LivePlayerShell>
    );
}

interface Session {
    code: number;
    seat: number;
    name: string;
    seatToken: string;
}

function CodenamesPhone({ code, seat, name, seatToken }: Session) {
    const state = useGameState<CodenamesState>({ game: CODENAMES_ID, code });
    const team = state?.teams[seat];
    const isSpy = !!state && !!team && state.spies[team] === seat && state.phase !== 'setup';
    const secret = usePrivateState<SpySecret>({
        game: CODENAMES_ID,
        code,
        round: state?.secretRound ?? 0,
        seat,
        seatToken,
        active: isSpy && !state.settled,
    });
    const { submit, failing } = useSubmitInput<PhoneInput>({
        game: CODENAMES_ID,
        code,
        seat,
        seatToken,
    });

    const isMyTurn =
        !!state &&
        state.active === team &&
        ((state.phase === 'clue' && isSpy) || (state.phase === 'guess' && !isSpy));
    // Once per turn, not once per card.
    useCue('turn', isMyTurn, `${state?.match}-${state?.phase}-${state?.clues.length}`);

    if (!state) return <LiveWaiting name={name} emoji={codenamesManifest.emoji} />;
    if (!state.players.some((player) => player.seat === seat)) return <LateJoinCard name={name} />;
    if (state.phase === 'setup' || !team) {
        return <LiveWaiting name={name} emoji={codenamesManifest.emoji} />;
    }

    const send = (value: PhoneInput) => submit(state.inputRound, value);
    // The map of the previous match may still be on its way out.
    const key = secret?.match === state.match ? secret.key : null;

    return (
        <PhoneStage className="gap-0 py-1 short:gap-0 short:py-0">
            <div className="flex w-full flex-1 flex-col gap-2">
                <Score state={state} team={team} />
                {state.phase === 'final' ? (
                    <FinalPhone state={state} team={team} />
                ) : isSpy ? (
                    <SpyPhone key={state.nonce} state={state} team={team} map={key} onSend={send} />
                ) : (
                    <GuesserPhone
                        key={state.nonce}
                        seat={seat}
                        state={state}
                        team={team}
                        onSend={send}
                    />
                )}
                {failing && (
                    <p role="status" className="text-sm text-amber-300">
                        Sin conexión. Lo seguimos intentando…
                    </p>
                )}
            </div>
        </PhoneStage>
    );
}

/** Words left on each side, with yours marked, and the clock between them. */
function Score({ state, team }: { state: CodenamesState; team: Team }) {
    const chip = (side: Team) => (
        <Chip
            className={ClassnameHelper.join(
                'text-sm',
                TEAM_LOOK[side].chip,
                state.active === side && state.phase !== 'final' && 'ring-2 ring-current',
            )}
        >
            <span className="capitalize">{TEAM_LOOK[side].name}</span>
            {side === team && <span className="font-normal">(tú)</span>}
            <span className="font-bold tabular-nums text-white">
                {state.remaining[side]}
                <span className="sr-only"> por encontrar</span>
            </span>
        </Chip>
    );
    return (
        <div className="flex w-full shrink-0 items-center justify-between gap-2">
            {chip(TEAMS[0])}
            <Countdown endsAt={state.endsAt} totalMs={state.clockSeconds * 1_000} />
            {chip(TEAMS[1])}
        </div>
    );
}

/** The clue in play, or who is thinking of one, and what the last card did. */
function TurnLine({ state, children }: { state: CodenamesState; children?: ReactNode }) {
    const { clue, active } = state;
    const note = [lastLine(state), clue && guessesLabel(state.guessesLeft)]
        .filter(Boolean)
        .join(' ');
    return (
        <div role="status" className="flex shrink-0 flex-col items-center">
            <p
                className={ClassnameHelper.join(
                    'max-w-full break-words font-extrabold leading-tight',
                    TEAM_LOOK[active].text,
                    clue ? 'text-2xl uppercase' : 'text-lg',
                )}
            >
                {clue
                    ? `${clue.text || 'En voz alta'} · ${clue.number}`
                    : `${nameOf(state, state.spies[active])} piensa la pista`}
            </p>
            <p className="text-balance text-sm leading-tight text-gray-300">{children ?? note}</p>
        </div>
    );
}

const publicTiles = (state: CodenamesState): Tile[] =>
    state.words.map((word, index) => {
        const color = state.colors[index] ?? null;
        // While playing, what is out fades; at the end, what nobody found does.
        return { index, word, color, isDim: !!color && state.settled !== state.revealed[index] };
    });

/** The spymaster's own words first: that is the list a clue is made from. */
const mapTiles = (state: CodenamesState, map: CardColor[], team: Team): Tile[] => {
    const order: CardColor[] = [team, 'assassin', otherTeam(team), 'neutral'];
    return state.words
        .map((word, index) => ({
            index,
            word,
            color: map[index] ?? null,
            isDim: state.revealed[index] === true,
        }))
        .sort(
            (a, b) =>
                (a.color ? order.indexOf(a.color) : 0) - (b.color ? order.indexOf(b.color) : 0) ||
                a.index - b.index,
        );
};

function SpyPhone({
    state,
    team,
    map,
    onSend,
}: {
    state: CodenamesState;
    team: Team;
    map: CardColor[] | null;
    onSend: (value: PhoneInput) => void;
}) {
    const [draft, setDraft] = useState('');
    const [number, setNumber] = useState(1);
    const [problem, setProblem] = useState<string | null>(null);
    const [sent, setSent] = useState(false);

    if (!map) return <p className="m-auto text-sm text-gray-300">Trayendo el mapa…</p>;

    const isMine = state.phase === 'clue' && state.active === team;
    const most = Math.min(MAX_CLUE_NUMBER, Math.max(1, state.remaining[team]));
    const give = (clue: string) => {
        setSent(true);
        feedback('lock');
        onSend({ nonce: state.nonce, clue, number });
    };
    const onSubmit = (event: FormEvent) => {
        event.preventDefault();
        const found = clueProblem(draft, state.words, (index) => !state.revealed[index]);
        setProblem(found);
        if (!found) give(draft.trim());
    };

    return (
        <>
            {isMine ? (
                <p
                    role="status"
                    className={ClassnameHelper.join(
                        'shrink-0 text-sm font-semibold leading-tight',
                        problem ? 'text-amber-300' : 'text-white',
                    )}
                >
                    {problem ?? 'Te toca: una palabra que una varias de las vuestras.'}
                </p>
            ) : (
                <TurnLine state={state}>
                    {state.active === team && state.phase === 'guess'
                        ? 'Cara de póker: ni un gesto. 🤫'
                        : undefined}
                </TurnLine>
            )}
            <TileGrid tiles={mapTiles(state, map, team)} label="Mapa secreto" />
            {isMine &&
                (sent ? (
                    <p className="shrink-0 py-2 text-sm text-gray-300">Enviando la pista…</p>
                ) : (
                    <form onSubmit={onSubmit} className="flex w-full shrink-0 flex-col gap-1.5">
                        <TextInput
                            value={draft}
                            onChange={(event) => {
                                setDraft(event.target.value);
                                setProblem(null);
                            }}
                            maxLength={MAX_CLUE_LENGTH}
                            placeholder="Tu pista"
                            aria-label="Tu pista"
                            autoComplete="off"
                            autoCapitalize="none"
                            enterKeyHint="send"
                        />
                        <Stepper
                            label="¿Cuántas cartas une?"
                            value={Math.min(number, most)}
                            min={1}
                            max={most}
                            onChange={setNumber}
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant="secondary" onPress={() => give('')}>
                                En voz alta
                            </Button>
                            <Button
                                type="submit"
                                variant="accent"
                                accentClass={TEAM_LOOK[team].solidButton}
                                isDisabled={!draft.trim()}
                            >
                                Dar la pista
                            </Button>
                        </div>
                    </form>
                ))}
        </>
    );
}

function GuesserPhone({
    seat,
    state,
    team,
    onSend,
}: {
    seat: number;
    state: CodenamesState;
    team: Team;
    onSend: (value: PhoneInput) => void;
}) {
    // Undefined until this phone points at something: after a reload the room still remembers.
    const [mine, setMine] = useState<number | null | undefined>(undefined);
    const [passing, setPassing] = useState(false);
    const [sent, setSent] = useState(false);

    const plays = state.phase === 'guess' && state.active === team;
    const card = mine === undefined ? (state.points[seat] ?? null) : mine;
    const pointersAt = (index: number): string[] =>
        state.players
            .filter((player) => player.seat !== seat && state.points[player.seat] === index)
            .map((player) => player.name);

    const point = (index: number) => {
        const next = card === index ? null : index;
        feedback('tap');
        setMine(next);
        setPassing(false);
        onSend({ nonce: state.nonce, act: 'point', card: next });
    };
    const finish = (act: 'uncover' | 'pass') => {
        feedback('lock');
        setSent(true);
        onSend({ nonce: state.nonce, act, card: act === 'uncover' ? card : null });
    };

    return (
        <>
            <TurnLine state={state} />
            <TileGrid
                tiles={publicTiles(state)}
                label="Palabras del tablero"
                selected={plays ? card : null}
                pointers={pointersAt}
                onPress={plays && !sent ? point : undefined}
            />
            {!plays ? (
                <p className="shrink-0 pb-1 text-sm text-gray-400">
                    {state.active !== team
                        ? 'Juega el rival. Id mirando cuáles pueden ser vuestras.'
                        : 'Id mirando el tablero: ahora os toca.'}
                </p>
            ) : sent ? (
                <p role="status" className="shrink-0 py-3 text-sm text-gray-300">
                    {passing ? 'Pasando el turno…' : 'Destapando…'}
                </p>
            ) : (
                <div className="flex w-full shrink-0 gap-2">
                    <Button
                        variant="secondary"
                        className="shrink-0 px-4"
                        onPress={() => (passing ? finish('pass') : setPassing(true))}
                    >
                        {passing ? 'Sí, pasar' : 'Pasar'}
                    </Button>
                    <Button
                        variant="accent"
                        accentClass={TEAM_LOOK[team].solidButton}
                        className="min-w-0 flex-1 px-3"
                        isDisabled={card === null}
                        onPress={() => finish('uncover')}
                    >
                        <span className="truncate">
                            {card === null
                                ? 'Señala una carta'
                                : `Destapar «${state.words[card] ?? ''}»`}
                        </span>
                    </Button>
                </div>
            )}
        </>
    );
}

function FinalPhone({ state, team }: { state: CodenamesState; team: Team }) {
    const won = state.winner === team;
    useCue(won ? 'success' : 'fail', true, state.match);
    return (
        <>
            <div role="status" className="shrink-0">
                <p
                    className={ClassnameHelper.join(
                        'text-2xl font-extrabold',
                        won ? TEAM_LOOK[team].text : 'text-white',
                    )}
                >
                    {won ? '¡Habéis ganado! 🏆' : 'Otra vez será'}
                </p>
                <p className="text-balance text-sm text-gray-300">{endingLine(state)}</p>
            </div>
            <TileGrid tiles={publicTiles(state)} label="Mapa de la partida" />
            <p className="shrink-0 text-sm text-gray-300">
                {state.settled ? (
                    <>
                        Partidas: rojo {state.wins.red}, azul {state.wins.blue}. La siguiente se
                        lanza desde el tablero.
                    </>
                ) : (
                    'El mapa completo, en unos segundos.'
                )}
            </p>
        </>
    );
}
