'use client';

import { IconButton } from '@/platform/ui/Button';
import { ControlLabel } from '@/platform/ui/ControlLabel';
import { stepValue } from '@/platform/ui/stepper-value';
import { ClassnameHelper } from '@/platform/util/classnames';
import { useId } from 'react';
import { BiMinus, BiPlus } from 'react-icons/bi';

export interface StepperProps {
    value: number;
    min: number;
    max: number;
    step?: number;
    /** Shown and announced after the number: `s`, `rondas`… */
    unit?: string;
    onChange: (value: number) => void;
    label: string;
    hint?: string;
    /** `md` = a row in a list of settings. `lg` = the one question of a screen, label above. */
    size?: 'md' | 'lg';
    isDisabled?: boolean;
}

/** A number picked with − and +. */
export function Stepper({
    value,
    min,
    max,
    step = 1,
    unit,
    onChange,
    label,
    hint,
    size = 'md',
    isDisabled = false,
}: StepperProps) {
    const id = useId();
    const hintId = `${id}-hint`;
    const large = size === 'lg';
    const move = (direction: 1 | -1) => onChange(stepValue(value, direction, { min, max, step }));

    return (
        <div
            role="group"
            aria-labelledby={id}
            aria-describedby={hint ? hintId : undefined}
            className={ClassnameHelper.join(
                'flex w-full items-center',
                large ? 'flex-col gap-4 text-center' : 'min-h-12 justify-between gap-4',
            )}
        >
            <ControlLabel id={id} hintId={hintId} label={label} hint={hint} />
            <div
                className={ClassnameHelper.join(
                    'flex shrink-0 items-center',
                    large ? 'gap-5' : 'gap-1',
                )}
            >
                <IconButton
                    aria-label={`Menos: ${label}`}
                    onPress={() => move(-1)}
                    isDisabled={isDisabled || value <= min}
                >
                    <BiMinus size={22} />
                </IconButton>
                {/* <output> is a polite live region: each press is read out, the first value is not. */}
                <output
                    className={ClassnameHelper.join(
                        'flex flex-wrap items-baseline justify-center gap-x-1 text-center font-bold tabular-nums',
                        large ? 'min-w-20 text-5xl' : 'min-w-[4.5rem] text-lg',
                        isDisabled ? 'text-white/40' : 'text-white',
                    )}
                >
                    <span className="font-mono">{value}</span>
                    {unit && <span className="text-sm font-medium text-gray-400">{unit}</span>}
                </output>
                <IconButton
                    aria-label={`Más: ${label}`}
                    onPress={() => move(1)}
                    isDisabled={isDisabled || value >= max}
                >
                    <BiPlus size={22} />
                </IconButton>
            </div>
        </div>
    );
}
