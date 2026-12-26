'use client';

import { feedback } from '@/platform/feedback';
import { FOCUS_RING } from '@/platform/ui/Button';
import { Chip } from '@/platform/ui/Chip';
import { ConfettiBurst } from '@/platform/ui/Confetti';
import { Countdown } from '@/platform/ui/Countdown';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { PlayerChips } from '@/platform/ui/PlayerChips';
import { useRadioGroup } from '@/platform/ui/radio-group';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { listNames, pointsLabel } from '../_shared/text';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Accusation, HandResult, jurorsOf, SpyfallState, standings } from './domain';
import { acc, nameOf } from './look';

/** The hand's clock. While it is stopped it shows what is left; without one, nothing. */
export function Clock({ state, size }: { state: SpyfallState; size?: 'sm' | 'lg' }) {
    return (
        <Countdown
            endsAt={state.endsAt}
            totalMs={state.endsAt === null ? state.remainingMs : state.totalMs}
            size={size}
        />
    );
}

/** What to do now, or how the last accusation went. */
export function TalkLine({ state, me }: { state: SpyfallState; me?: number }) {
    const { acquittal, asker } = state;
    if (acquittal) {
        const doubters = acquittal.doubters.map((seat) => nameOf(state, seat));
        return (
            <>
                {nameOf(state, acquittal.accused)} se libra
                {doubters.length === 0
                    ? ': faltaban votos'
                    : doubters.length > 2
                      ? `: ${doubters.length} no lo veían claro`
                      : `: ${listNames(doubters)} no lo ${doubters.length > 1 ? 'veían' : 'veía'} claro`}
                . Seguid preguntando.
            </>
        );
    }
    return asker === me
        ? 'Empiezas tú: pregunta a quien quieras'
        : `Empieza preguntando ${nameOf(state, asker)}`;
}

/** Who has answered already: the waiting has names, so the table does the hurrying. */
export function Answered({
    state,
    seats,
    me,
}: {
    state: SpyfallState;
    /** Who has to answer; everybody by default. */
    seats?: number[];
    me?: number;
}) {
    return (
        <PlayerChips
            players={state.players
                .filter(({ seat }) => !seats || seats.includes(seat))
                .map((player) => ({
                    ...player,
                    status: state.ready.includes(player.seat) ? 'ready' : 'waiting',
                }))}
            me={me}
            accentChip={acc.chip}
        />
    );
}

export const jurorSeats = (state: SpyfallState, accusation: Accusation): number[] =>
    jurorsOf(state.players, accusation).map(({ seat }) => seat);

/** What it takes to condemn, which is not the same with two spies about. */
export const juryRule = (state: SpyfallState): string =>
    state.spyCount > 1
        ? 'Con dos espías se perdona un «no». Con más, se libra.'
        : 'Un solo «no» y se libra.';

/** The list on the shared screen. */
export function PlaceList({ places }: { places: string[] }) {
    return (
        <ul
            aria-label="Lugares posibles"
            className="grid w-full grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6 tv:gap-2"
        >
            {places.map((place) => (
                <li
                    key={place}
                    className="flex min-h-9 items-center justify-center rounded-xl bg-white/5 px-1.5 py-1 text-xs font-semibold leading-tight text-gray-200 ring-1 ring-inset ring-white/10 sm:text-sm tv:min-h-14 tv:text-lg tv:leading-tight"
                >
                    {place}
                </li>
            ))}
        </ul>
    );
}

const PHONE_GRID =
    'grid min-h-0 w-full flex-1 auto-rows-min grid-cols-3 gap-1.5 overflow-y-auto p-1';
const PHONE_CELL = ClassnameHelper.join(
    'flex min-h-11 items-center justify-center rounded-xl px-1 text-xs font-semibold leading-tight ring-1 ring-inset transition short:min-h-9',
    FOCUS_RING,
);
const OPEN_CELL = 'bg-white/5 text-white ring-white/15';
const CROSSED_CELL = 'bg-transparent text-gray-500 line-through ring-white/5';

/** The list as a notepad: a tap crosses a place out. */
export function PlaceNotes({
    places,
    crossed,
    onToggle,
}: {
    places: string[];
    crossed: string[];
    onToggle: (place: string) => void;
}) {
    return (
        <div role="group" aria-label="Lugares posibles" className={PHONE_GRID}>
            {places.map((place) => {
                const isOut = crossed.includes(place);
                return (
                    <button
                        key={place}
                        type="button"
                        aria-pressed={isOut}
                        aria-label={`Tachar ${place}`}
                        onClick={() => {
                            feedback('tap');
                            onToggle(place);
                        }}
                        className={ClassnameHelper.join(
                            PHONE_CELL,
                            isOut ? CROSSED_CELL : OPEN_CELL,
                        )}
                    >
                        {place}
                    </button>
                );
            })}
        </div>
    );
}

/** The list as an answer, with the player's own notes still on it. */
export function PickPlace({
    places,
    crossed,
    value,
    onChange,
    isDisabled,
}: {
    places: string[];
    crossed: string[];
    value: string | null;
    onChange: (place: string) => void;
    isDisabled: boolean;
}) {
    const items = places.map((place) => ({ value: place, disabled: isDisabled }));
    const radioProps = useRadioGroup({ items, value, onChange });
    return (
        <div role="radiogroup" aria-label="¿Dónde estáis?" className={PHONE_GRID}>
            {items.map((item) => (
                <button
                    key={item.value}
                    {...radioProps(item)}
                    className={ClassnameHelper.join(
                        PHONE_CELL,
                        item.value === value
                            ? `ring-white/25 ${acc.solidButton}`
                            : crossed.includes(item.value)
                              ? CROSSED_CELL
                              : OPEN_CELL,
                    )}
                >
                    {item.value}
                </button>
            ))}
        </div>
    );
}

type Truth = NonNullable<SpyfallState['truth']>;

const whyLine = (state: SpyfallState, truth: Truth, { winner, ending }: HandResult): string => {
    const plural = truth.spies.length > 1;
    if (ending.why === 'escaped') {
        return plural
            ? 'La mesa no se ha puesto de acuerdo y los espías se han ido silbando.'
            : 'La mesa no se ha puesto de acuerdo y el espía se ha ido silbando.';
    }
    const name = nameOf(state, ending.seat);
    switch (ending.why) {
        case 'guessed':
            return `${name} ha parado el reloj y ha clavado el lugar.`;
        case 'missed':
            return ending.guess === null
                ? `${name} ha parado el reloj y se ha quedado en blanco.`
                : `${name} ha parado el reloj y ha dicho «${ending.guess}». Pues no.`;
        case 'accused':
        case 'voted':
            if (winner === 'spies') {
                return `Habéis condenado a ${name}, que no era espía. Su papel: «${truth.roles[ending.seat] ?? ''}».`;
            }
            return ending.why === 'accused'
                ? `${nameOf(state, ending.accuser)} ha acusado a ${name} y la mesa le ha creído.`
                : `La votación ha señalado a ${name}, y con razón.`;
    }
};

/** Everyone, who they were and how the scoreboard stands: the leader first. */
function Cast({
    state,
    truth,
    result,
    me,
}: {
    state: SpyfallState;
    truth: Truth;
    result: HandResult;
    me?: number;
}) {
    return (
        <ul
            aria-label="Quién era quién y marcador"
            className="grid min-h-0 w-full auto-rows-min gap-1.5 overflow-y-auto sm:grid-cols-2 tv:grid-cols-3 tv:gap-3"
        >
            {standings(state).map(({ id, name, score }) => {
                const isSpy = truth.spies.includes(id);
                const gained = result.gained[id] ?? 0;
                return (
                    <li key={id}>
                        <Surface
                            tone={isSpy ? 'plain' : 'inset'}
                            radius="xl"
                            className={ClassnameHelper.join(
                                'flex items-center gap-3 px-3 py-1.5 text-left tv:px-4 tv:py-3',
                                isSpy && acc.highlight,
                            )}
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-white tv:text-xl">
                                    {name}
                                    {id === me && ' (tú)'}
                                </span>
                                <span className="block truncate text-xs text-gray-300 tv:text-base">
                                    {isSpy ? '🕵️ Espía' : truth.roles[id]}
                                </span>
                            </span>
                            {gained > 0 && (
                                <span
                                    className={ClassnameHelper.join(
                                        'shrink-0 text-sm font-bold tabular-nums tv:text-xl',
                                        acc.text,
                                    )}
                                >
                                    +{gained}
                                </span>
                            )}
                            <span className="w-6 shrink-0 text-right font-bold tabular-nums text-white tv:text-2xl">
                                <span className="sr-only">Total: </span>
                                {score}
                            </span>
                        </Surface>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * The payoff. The name comes a beat after the question, on every screen at once: people should be
 * looking at each other's faces when it lands.
 */
export function Reveal({ state, me }: { state: SpyfallState; me?: number }) {
    const [open, setOpen] = useState(false);
    const { truth, result } = state;
    const gained = me === undefined ? null : (result?.gained[me] ?? 0);
    const cue = gained === null ? 'reveal' : gained > 0 ? 'success' : 'fail';
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setOpen(true);
            feedback(cue);
        }, 1_300);
        return () => window.clearTimeout(timer);
    }, [cue]);

    if (!truth || !result) return null;
    const plural = truth.spies.length > 1;

    if (!open) {
        return (
            <>
                <span aria-hidden="true" className="text-7xl short:text-5xl tv:text-9xl">
                    🕵️
                </span>
                <p className="text-3xl font-extrabold text-white tv:text-6xl">
                    {plural ? 'Los espías eran…' : 'El espía era…'}
                </p>
            </>
        );
    }

    const headline =
        result.winner === 'table' ? 'Gana la mesa' : plural ? 'Ganan los espías' : 'Gana el espía';
    return (
        <>
            {(gained === null || gained > 0) && (
                <ConfettiBurst colors={acc.confetti} intensity="round" />
            )}
            <motion.div
                className="flex w-full shrink-0 flex-col items-center gap-2 text-center"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 280, damping: 18 }}
            >
                <Eyebrow className="tv:text-lg">
                    {plural ? 'Los espías eran' : 'El espía era'}
                </Eyebrow>
                <h1
                    className={ClassnameHelper.join(
                        'max-w-full text-balance break-words text-4xl font-extrabold short:text-3xl tv:text-7xl',
                        acc.text,
                    )}
                >
                    {listNames(truth.spies.map((seat) => nameOf(state, seat)))}
                </h1>
                <p className="text-balance text-sm text-gray-200 tv:text-2xl">
                    {whyLine(state, truth, result)}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                    <Chip className={ClassnameHelper.join('text-sm tv:text-xl', acc.chip)}>
                        {headline}
                        {gained !== null && gained > 0 && `: te llevas ${pointsLabel(gained)}`}
                    </Chip>
                    <Chip className="text-sm tv:text-xl">📍 {truth.place}</Chip>
                </div>
            </motion.div>
            <Cast state={state} truth={truth} result={result} me={me} />
        </>
    );
}
