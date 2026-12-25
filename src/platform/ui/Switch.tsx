'use client';

import { FOCUS_RING } from '@/platform/ui/Button';
import { ControlLabel } from '@/platform/ui/ControlLabel';
import { ClassnameHelper } from '@/platform/util/classnames';
import { useId } from 'react';

export interface SwitchProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    hint?: string;
    /** Fill when on: `accentOf(...).solidButton`. Purple, the arcade's own colour, by default. */
    accentClass?: string;
    isDisabled?: boolean;
}

/** A setting that is on or off. The whole row is the control, so the label is part of the target. */
export function Switch({
    checked,
    onChange,
    label,
    hint,
    accentClass = 'bg-purple-600',
    isDisabled = false,
}: SwitchProps) {
    const id = useId();
    const hintId = `${id}-hint`;
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={id}
            aria-describedby={hint ? hintId : undefined}
            disabled={isDisabled}
            onClick={() => onChange(!checked)}
            className={ClassnameHelper.join(
                'flex min-h-12 w-full items-center justify-between gap-4 rounded-xl transition',
                'disabled:cursor-not-allowed disabled:opacity-50',
                FOCUS_RING,
            )}
        >
            <ControlLabel id={id} hintId={hintId} label={label} hint={hint} />
            <span
                aria-hidden="true"
                className={ClassnameHelper.join(
                    'flex h-7 w-12 shrink-0 items-center rounded-full p-1 ring-1 ring-inset transition-colors',
                    checked ? 'ring-transparent' : 'bg-white/10 ring-white/25',
                    checked && accentClass,
                )}
            >
                <span
                    className={ClassnameHelper.join(
                        'size-5 rounded-full shadow transition',
                        checked ? 'translate-x-5 bg-white' : 'bg-gray-300',
                    )}
                />
            </span>
        </button>
    );
}
