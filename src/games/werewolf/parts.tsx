'use client';

import { FOCUS_RING } from '@/platform/ui/Button';
import { Chip } from '@/platform/ui/Chip';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { useRadioGroup } from '@/platform/ui/radio-group';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { listNames } from '../_shared/text';
import { motion } from 'framer-motion';
import { BLANK } from './domain';
import { acc, cardLabel } from './look';
import { ROLES } from './roles';
import { nameIn, type PublicDeath, type StoryPart, type WerewolfState, WINNER_TEXT } from './views';

/** Pieces both halves of the game — the shared board and every phone — draw the same way. */

/** What the narrator is saying. */
export function Tale({ children }: { children: string }) {
    return (
        <p className="text-balance text-xl font-bold text-white sm:text-3xl short:text-lg tv:text-5xl">
            {children}
        </p>
    );
}

/** Which cards are in play, never whose. */
export function Cast({ state }: { state: WerewolfState }) {
    return (
        <ul aria-label="Cartas en juego" className="flex flex-wrap justify-center gap-2">
            {state.cast.map(({ role, count }) => (
                <li key={role}>
                    <Chip className="tv:text-lg">
                        <span aria-hidden="true">{ROLES[role].emoji}</span>
                        <span className="font-bold tabular-nums text-white">{count}</span>
                        {count === 1 ? ROLES[role].label : ROLES[role].plural}
                    </Chip>
                </li>
            ))}
        </ul>
    );
}

/** How far along the night is. Only a number: a name here would tell who has a power. */
export function NightProgress({ state }: { state: WerewolfState }) {
    const total = state.alive.length;
    return (
        <div className="flex w-full max-w-xs flex-col gap-2 tv:max-w-xl">
            <div className="h-2 overflow-hidden rounded-full bg-white/10 tv:h-3">
                <motion.div
                    className="h-full origin-left rounded-full bg-amber-400"
                    initial={false}
                    animate={{ scaleX: total > 0 ? state.ready / total : 0 }}
                />
            </div>
            <p role="status" className="text-sm text-gray-400 tv:text-xl">
                {state.ready} de {total} han terminado
            </p>
        </div>
    );
}

const CAUSE_TEXT: Record<PublicDeath['cause'], string> = {
    night: 'No ha llegado al desayuno',
    love: 'Se va detrás, por amor',
    vote: 'Sale por votación',
    hunter: 'Se lo lleva el cazador',
};

/** Who has just left, and the card they had if the table plays with them open. */
function Fallen({ state }: { state: WerewolfState }) {
    return (
        <ul className="flex w-full flex-wrap justify-center gap-3">
            {state.fallen.map(({ seat, cause }, index) => {
                const role = state.roles[seat];
                return (
                    <motion.li
                        key={seat}
                        className="min-w-40 flex-1 sm:max-w-64 tv:max-w-md"
                        initial={{ opacity: 0, rotateY: 90 }}
                        animate={{ opacity: 1, rotateY: 0 }}
                        transition={{ delay: 0.5 + index * 0.4, duration: 0.4 }}
                    >
                        <Surface
                            tone="plain"
                            radius="2xl"
                            className={ClassnameHelper.join(
                                'flex flex-col items-center gap-1 p-4 short:p-3',
                                acc.highlight,
                            )}
                        >
                            <span
                                aria-hidden="true"
                                className="text-4xl short:text-3xl tv:text-7xl"
                            >
                                {role ? ROLES[role].emoji : '🂠'}
                            </span>
                            <span className="max-w-full truncate text-lg font-extrabold text-white tv:text-4xl">
                                {nameIn(state, seat)}
                            </span>
                            <span className="text-sm font-semibold text-gray-200 tv:text-2xl">
                                {role ? ROLES[role].label : 'Se lleva el secreto'}
                            </span>
                            <span className="text-xs text-gray-400 tv:text-lg">
                                {CAUSE_TEXT[cause]}
                            </span>
                        </Surface>
                    </motion.li>
                );
            })}
        </ul>
    );
}

/** Who voted for whom: the best evidence for tomorrow. */
function Ballot({ state }: { state: WerewolfState }) {
    if (!state.ballot) return null;
    const voters = new Map<number, string[]>();
    for (const [voter, target] of Object.entries(state.ballot)) {
        voters.set(target, [...(voters.get(target) ?? []), nameIn(state, Number(voter))]);
    }
    const rows = [...voters].sort(([, a], [, b]) => b.length - a.length);
    if (rows.length === 0) return <p className="text-sm text-gray-400">No ha votado nadie.</p>;
    return (
        <ul aria-label="Votos" className="flex w-full max-w-md flex-col gap-1.5 tv:max-w-3xl">
            {rows.map(([target, names]) => (
                <li
                    key={target}
                    className="flex items-baseline gap-2 text-left text-sm text-gray-300 tv:text-xl"
                >
                    <span className="w-6 shrink-0 text-right font-bold tabular-nums text-white tv:w-10">
                        {names.length}
                    </span>
                    <span className="max-w-[45%] shrink-0 truncate font-semibold text-white">
                        {target === BLANK ? 'En blanco' : nameIn(state, target)}
                    </span>
                    <span className="min-w-0 text-gray-400">{listNames(names)}</span>
                </li>
            ))}
        </ul>
    );
}

const NEWS_LOOK: Partial<Record<WerewolfState['phase'], { emoji: string; title: string }>> = {
    morning: { emoji: '🌅', title: 'Las noticias de la mañana' },
    verdict: { emoji: '⚖️', title: 'El pueblo decide' },
    shot: { emoji: '🏹', title: 'El último disparo' },
};

/** Morning, verdict or last shot: what has happened, told and shown. */
export function News({ state }: { state: WerewolfState }) {
    const look = NEWS_LOOK[state.phase];
    if (!look) return null;
    return (
        <>
            <div className="flex flex-col items-center gap-2">
                <span aria-hidden="true" className="text-5xl short:text-4xl tv:text-8xl">
                    {look.emoji}
                </span>
                <Eyebrow className={ClassnameHelper.join(acc.text, 'tv:text-xl')}>
                    {look.title}
                </Eyebrow>
            </div>
            <Tale>{state.tale}</Tale>
            {state.fallen.length > 0 && <Fallen state={state} />}
            <Ballot state={state} />
        </>
    );
}

/** What the village answered during the night, with nobody's name on it. */
export function Curiosities({ state }: { state: WerewolfState }) {
    if (state.curiosities.length === 0) return null;
    return (
        <Surface tone="inset" radius="2xl" className="w-full px-4 py-3 tv:px-6 tv:py-5">
            <Eyebrow className="tv:text-lg">Lo que se dijo anoche</Eyebrow>
            {state.curiosities.map((line) => (
                <p key={line} className="mt-1 text-sm text-gray-200 tv:text-2xl">
                    {line}
                </p>
            ))}
        </Surface>
    );
}

/** How it ended and why. */
export function WinnerHero({ state }: { state: WerewolfState }) {
    if (!state.winner) return null;
    const { emoji, title, reason } = WINNER_TEXT[state.winner];
    return (
        <motion.div
            className="flex shrink-0 flex-col items-center gap-1"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        >
            <span aria-hidden="true" className="text-6xl short:text-4xl tv:text-8xl">
                {emoji}
            </span>
            <h1
                className={ClassnameHelper.join(
                    'text-3xl font-extrabold short:text-2xl tv:text-6xl',
                    acc.text,
                )}
            >
                {title}
            </h1>
            <p className="text-balance text-sm text-gray-300 tv:text-xl">{reason}</p>
        </motion.div>
    );
}

/** The whole match, night by night, and who was who. The only part of the ending that scrolls. */
export function Story({ state, me }: { state: WerewolfState; me?: number }) {
    return (
        <div className="flex min-h-40 w-full flex-col gap-3 overflow-y-auto text-left">
            <Surface tone="inset" radius="2xl" className="shrink-0 px-4 py-3">
                <Eyebrow>Las cartas</Eyebrow>
                <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3">
                    {state.players.map(({ seat, name }) => (
                        <li
                            key={seat}
                            className={ClassnameHelper.join(
                                'truncate text-sm tv:text-xl',
                                state.winners.includes(seat)
                                    ? 'font-semibold text-white'
                                    : 'text-gray-400',
                            )}
                        >
                            <span aria-hidden="true">{ROLES[state.roles[seat]].emoji}</span> {name}
                            {seat === me && ' (tú)'}
                            <span className="sr-only">, {ROLES[state.roles[seat]].label}</span>
                        </li>
                    ))}
                </ul>
            </Surface>
            {state.story.map((part) => (
                <StoryCard key={part.title} part={part} />
            ))}
        </div>
    );
}

function StoryCard({ part }: { part: StoryPart }) {
    return (
        <Surface tone="inset" radius="2xl" className="shrink-0 px-4 py-3">
            <Eyebrow className={acc.text}>{part.title}</Eyebrow>
            <ul className="mt-1 flex flex-col gap-1">
                {part.lines.length === 0 && (
                    <li className="text-sm text-gray-400 tv:text-xl">No pasó nada de nada.</li>
                )}
                {part.lines.map((line) => (
                    <li key={line} className="text-sm text-gray-200 tv:text-xl">
                        {line}
                    </li>
                ))}
            </ul>
        </Surface>
    );
}

/** One of a few sentences. For names there is `PickPlayer`. */
export function ChoiceList<T extends string>({
    options,
    value,
    onChange,
    'aria-label': ariaLabel,
}: {
    options: readonly { value: T; label: string }[];
    value: T | null;
    onChange: (value: T) => void;
    'aria-label': string;
}) {
    const radioProps = useRadioGroup({
        items: options.map((option) => ({ value: option.value, disabled: false })),
        value,
        onChange,
    });
    return (
        <div role="radiogroup" aria-label={ariaLabel} className="flex w-full flex-col gap-2">
            {options.map((option) => (
                <button
                    key={option.value}
                    {...radioProps({ value: option.value, disabled: false })}
                    className={ClassnameHelper.join(
                        'min-h-14 w-full rounded-2xl px-4 py-2 font-semibold ring-1 ring-inset transition short:min-h-12',
                        FOCUS_RING,
                        option.value === value
                            ? acc.solidButton
                            : 'bg-white/5 text-white ring-white/15 hover:bg-white/10',
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

/** Everybody's card, for the eyes of whoever is already out. */
export function OpenCards({
    state,
    roles,
}: {
    state: WerewolfState;
    roles: WerewolfState['roles'];
}) {
    return (
        <ul className="grid w-full grid-cols-2 gap-x-3 gap-y-1 text-left">
            {state.players.map(({ seat, name }) => (
                <li
                    key={seat}
                    className={ClassnameHelper.join(
                        'truncate text-sm',
                        state.alive.includes(seat) ? 'text-white' : 'text-gray-500 line-through',
                    )}
                >
                    {roles[seat] && (
                        <span title={cardLabel(roles[seat])}>{ROLES[roles[seat]].emoji}</span>
                    )}{' '}
                    {name}
                </li>
            ))}
        </ul>
    );
}
