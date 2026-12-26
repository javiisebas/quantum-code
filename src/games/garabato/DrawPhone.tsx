'use client';

import { feedback } from '@/platform/feedback';
import { LocalStorageHelper } from '@/platform/persistence/local-storage';
import { Button, FOCUS_RING_LIGHT, IconButton } from '@/platform/ui/Button';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { ClassnameHelper } from '@/platform/util/classnames';
import { useTimeUp } from '../_shared/live/use-time-up';
import { useEffect, useMemo, useState } from 'react';
import { BiRefresh, BiTrash, BiUndo } from 'react-icons/bi';
import { DrawInput, GarabatoState, readDrawing, tidyTitle } from './domain';
import { SketchPad, SketchView } from './Drawing';
import { acc } from './look';
import { Clock, Waiting } from './parts';
import { decodeSketch, fitSketch, INKS, PEN_WIDTHS, Stroke } from './sketch';

const draftKey = (seat: number): string => `quantum:garabato-draft:${seat}`;

const PEN_NAMES = ['Trazo fino', 'Trazo medio', 'Trazo gordo'];
const DOT_SIZES = ['size-1.5', 'size-3', 'size-5'];

/**
 * The drawing table. The sheet is kept on this phone after every stroke, so a reload brings it
 * back, and what there is goes to the host by itself when the time is up.
 */
export function DrawPhone({
    seat,
    state,
    hand,
    onSend,
}: {
    seat: number;
    state: GarabatoState;
    /** The two phrases to choose from, or null while they are on their way. */
    hand: [string, string] | null;
    onSend: (value: DrawInput) => void;
}) {
    const { nonce } = state;
    const [saved] = useState(() =>
        readDrawing(LocalStorageHelper.getLocalStorageItem<unknown>(draftKey(seat)), nonce),
    );
    const [card, setCard] = useState<0 | 1>(saved?.card ?? 0);
    const [strokes, setStrokes] = useState<Stroke[]>(() => decodeSketch(saved?.strokes) ?? []);
    /** What «Borrar todo» took away, until something new is drawn. */
    const [binned, setBinned] = useState<Stroke[]>([]);
    const [finished, setFinished] = useState(saved?.done ?? false);
    const [color, setColor] = useState(0);
    const [size, setSize] = useState(1);
    const timeUp = useTimeUp(state.endsAt);

    const done = finished || timeUp;
    const sheet = useMemo<DrawInput>(
        () => ({ nonce, card, strokes: fitSketch(strokes), done }),
        [nonce, card, strokes, done],
    );
    useEffect(() => {
        LocalStorageHelper.setLocalStorageItem(draftKey(seat), sheet);
        if (sheet.done) onSend(sheet);
    }, [seat, sheet, onSend]);

    // A phone put away may not be back in time: leave the host what there is.
    useEffect(() => {
        const onHide = () => {
            if (document.visibilityState === 'hidden' && sheet.strokes !== '') onSend(sheet);
        };
        document.addEventListener('visibilitychange', onHide);
        return () => document.removeEventListener('visibilitychange', onHide);
    }, [sheet, onSend]);

    if (!hand) return <p className="text-gray-300">Pensando qué te va a tocar…</p>;
    const phrase = tidyTitle(hand[card]);

    if (done) {
        const blank = strokes.length === 0;
        return (
            <>
                <Eyebrow className={acc.text}>
                    {timeUp ? '¡Tiempo! Lápices arriba' : 'Obra entregada'}
                </Eyebrow>
                <SketchView
                    strokes={sheet.strokes}
                    label="Tu dibujo"
                    className="w-[min(100%,38dvh)]"
                />
                <p className="text-balance text-lg font-bold text-white">
                    {blank ? 'Una hoja en blanco. Muy conceptual.' : phrase}
                </p>
                {!timeUp && (
                    <Button
                        variant="secondary"
                        size="md"
                        onPress={() => {
                            setFinished(false);
                            onSend({ ...sheet, done: false });
                        }}
                    >
                        Retocarla
                    </Button>
                )}
                <Waiting state={state} me={seat} />
            </>
        );
    }

    const undo = () => {
        feedback('tap');
        if (strokes.length > 0) {
            setStrokes(strokes.slice(0, -1));
        } else {
            setStrokes(binned);
            setBinned([]);
        }
    };
    const clear = () => {
        feedback('tap');
        setBinned(strokes);
        setStrokes([]);
    };

    return (
        <>
            <div className="flex w-full shrink-0 items-center gap-2">
                <p className="min-w-0 flex-1 text-balance text-left text-lg font-extrabold leading-tight text-white">
                    {phrase}
                </p>
                {strokes.length === 0 && binned.length === 0 && (
                    <IconButton
                        aria-label="Cambiar de frase"
                        onPress={() => {
                            feedback('tap');
                            setCard(card === 0 ? 1 : 0);
                        }}
                    >
                        <BiRefresh size={22} />
                    </IconButton>
                )}
                <Clock state={state} />
            </div>
            <SketchPad
                strokes={strokes}
                color={color}
                size={size}
                onStroke={(stroke) => {
                    setStrokes((current) => [...current, stroke]);
                    setBinned([]);
                }}
            />
            <div
                role="group"
                aria-label="Color"
                className="grid w-full shrink-0 grid-cols-7 justify-items-center"
            >
                {INKS.map((ink, index) => (
                    <button
                        key={ink.name}
                        type="button"
                        aria-label={ink.name}
                        aria-pressed={color === index}
                        onClick={() => setColor(index)}
                        className={ClassnameHelper.join(
                            'flex size-11 items-center justify-center rounded-full',
                            FOCUS_RING_LIGHT,
                        )}
                    >
                        <span
                            className={ClassnameHelper.join(
                                'rounded-full transition-all',
                                color === index
                                    ? 'size-9 ring-2 ring-white ring-offset-2 ring-offset-gray-950'
                                    : 'size-7',
                            )}
                            style={{ backgroundColor: ink.hex }}
                        />
                    </button>
                ))}
            </div>
            <div className="flex w-full shrink-0 items-center justify-between gap-1">
                <div role="group" aria-label="Grosor" className="flex">
                    {PEN_WIDTHS.map((width, index) => (
                        <button
                            key={width}
                            type="button"
                            aria-label={PEN_NAMES[index]}
                            aria-pressed={size === index}
                            onClick={() => setSize(index)}
                            className={ClassnameHelper.join(
                                'flex size-11 items-center justify-center rounded-xl',
                                size === index && 'bg-white/10 ring-1 ring-inset ring-white/30',
                                FOCUS_RING_LIGHT,
                            )}
                        >
                            <span
                                className={ClassnameHelper.join('rounded-full', DOT_SIZES[index])}
                                style={{ backgroundColor: INKS[color].hex }}
                            />
                        </button>
                    ))}
                </div>
                <IconButton
                    aria-label="Deshacer"
                    isDisabled={strokes.length === 0 && binned.length === 0}
                    onPress={undo}
                >
                    <BiUndo size={22} />
                </IconButton>
                <IconButton
                    aria-label="Borrar todo"
                    isDisabled={strokes.length === 0}
                    onPress={clear}
                >
                    <BiTrash size={20} />
                </IconButton>
                <Button
                    variant="accent"
                    size="md"
                    accentClass={acc.solidButton}
                    isDisabled={strokes.length === 0}
                    onPress={() => {
                        feedback('lock');
                        setFinished(true);
                    }}
                >
                    ¡Listo!
                </Button>
            </div>
        </>
    );
}
