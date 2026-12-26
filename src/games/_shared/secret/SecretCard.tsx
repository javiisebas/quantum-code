'use client';

import { feedback } from '@/platform/feedback';
import { FOCUS_RING } from '@/platform/ui/Button';
import { Surface } from '@/platform/ui/Surface';
import { ClassnameHelper } from '@/platform/util/classnames';
import { KeyboardEvent, PointerEvent, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { BiFingerprint } from 'react-icons/bi';

const isHoldKey = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter';

/** A screen reader's double tap arrives as a pointer with no size or no pressure behind it. */
const isVirtual = ({ width, height, pressure, pointerType }: PointerEvent): boolean =>
    (width === 0 && height === 0) ||
    (pointerType === 'mouse' && width === 1 && height === 1 && pressure === 0);

/**
 * A face-down card that shows its content only while it is held, with a finger, the mouse, the
 * space bar or enter. Closed, it is the same for every role, and so is its size: give a new card a
 * new `key`, and never tint it by role. A screen reader cannot hold, so there a press opens it and
 * the next one closes it.
 *
 * The content cannot be interactive: the whole card is one button.
 */
export function SecretCard({
    accentClass,
    onPeek,
    hint = 'Mantén pulsado para ver tu carta',
    children,
}: {
    /** Tint of the fingerprint: `accentOf(...).highlight` or `.solidButton`. */
    accentClass: string;
    /** The first time this card is looked at. */
    onPeek?: () => void;
    hint?: string;
    children: ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const peeked = useRef(false);
    const pressed = useRef(false);
    const hintId = useId();

    const show = () => {
        setOpen(true);
        feedback('tap');
        if (peeked.current) return;
        peeked.current = true;
        onPeek?.();
    };
    const hide = () => setOpen(false);

    // Switching apps mid-hold never delivers the release, and would leave the secret in view.
    useEffect(() => {
        if (!open) return;
        const close = () => setOpen(false);
        window.addEventListener('blur', close);
        document.addEventListener('visibilitychange', close);
        return () => {
            window.removeEventListener('blur', close);
            document.removeEventListener('visibilitychange', close);
        };
    }, [open]);

    return (
        <Surface
            tone="solid"
            className="relative flex min-h-64 w-full shrink-0 select-none flex-col items-center gap-3 p-5 text-center short:min-h-52 short:p-4"
        >
            <div
                aria-live="assertive"
                className="flex w-full flex-1 flex-col items-center justify-center"
            >
                {open ? (
                    children
                ) : (
                    <span aria-hidden="true" className="text-6xl short:text-5xl">
                        🤫
                    </span>
                )}
            </div>
            {/* Where the thumb goes: at the bottom, so that it never covers what it uncovers. */}
            <span
                aria-hidden="true"
                className={ClassnameHelper.join(
                    'flex size-14 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ring-white/20 transition-transform',
                    accentClass,
                    open && 'scale-90',
                )}
            >
                <BiFingerprint size={32} />
            </span>
            <p id={hintId} className="text-sm text-gray-400">
                {open ? 'Suelta para taparla' : hint}
            </p>
            <button
                type="button"
                aria-labelledby={hintId}
                aria-pressed={open}
                className={ClassnameHelper.join(
                    'absolute inset-0 cursor-pointer touch-none select-none rounded-3xl [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]',
                    FOCUS_RING,
                )}
                onContextMenu={(event) => event.preventDefault()}
                onPointerDown={(event) => {
                    pressed.current = !isVirtual(event);
                    if (!pressed.current || event.button !== 0) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    show();
                }}
                onPointerUp={() => pressed.current && hide()}
                onPointerCancel={() => pressed.current && hide()}
                onLostPointerCapture={() => pressed.current && hide()}
                onKeyDown={(event) => {
                    if (!isHoldKey(event)) return;
                    event.preventDefault();
                    if (!event.repeat) show();
                }}
                onKeyUp={(event) => {
                    if (!isHoldKey(event)) return;
                    event.preventDefault();
                    hide();
                }}
                onBlur={hide}
                onClick={() => {
                    if (pressed.current) pressed.current = false;
                    else if (open) hide();
                    else show();
                }}
            />
        </Surface>
    );
}
