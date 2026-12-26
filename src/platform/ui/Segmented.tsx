'use client';

import { FOCUS_RING } from '@/platform/ui/Button';
import { useRadioGroup } from '@/platform/ui/radio-group';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import { useId } from 'react';

export interface SegmentedOption<T extends string> {
    value: T;
    label: string;
}

export interface SegmentedProps<T extends string> {
    options: readonly SegmentedOption<T>[];
    value: T;
    onChange: (value: T) => void;
    /** Fill of the chosen option: `accentOf(...).solidButton`. */
    accentClass: string;
    isDisabled?: boolean;
    'aria-label': string;
    /** Id of the text that explains the choice. */
    'aria-describedby'?: string;
}

/**
 * Choose one of a few short options, all in view. The options share the width equally and wrap to
 * a second row when their labels do not fit, so nothing is ever cut at 375px.
 */
export function Segmented<T extends string>({
    options,
    value,
    onChange,
    accentClass,
    isDisabled = false,
    'aria-label': ariaLabel,
    'aria-describedby': ariaDescribedBy,
}: SegmentedProps<T>) {
    const thumbId = useId();
    const radioProps = useRadioGroup({
        items: options.map((option) => ({ value: option.value, disabled: isDisabled })),
        value,
        onChange,
    });

    return (
        <div
            role="radiogroup"
            aria-label={ariaLabel}
            aria-describedby={ariaDescribedBy}
            aria-disabled={isDisabled || undefined}
            className="flex w-full flex-wrap gap-1 rounded-xl bg-white/5 p-1 ring-1 ring-inset ring-white/15"
        >
            {options.map((option) => {
                const selected = option.value === value;
                return (
                    <button
                        key={option.value}
                        {...radioProps({ value: option.value, disabled: isDisabled })}
                        className={ClassnameHelper.join(
                            'relative min-h-11 min-w-fit flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition',
                            'disabled:cursor-not-allowed',
                            FOCUS_RING,
                            !selected &&
                                'text-gray-300 enabled:hover:bg-white/5 enabled:hover:text-white disabled:opacity-50',
                        )}
                    >
                        {selected && (
                            <motion.span
                                layoutId={thumbId}
                                aria-hidden="true"
                                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                                className={ClassnameHelper.join(
                                    'pointer-events-none absolute inset-0 rounded-lg',
                                    accentClass,
                                )}
                            />
                        )}
                        {/* The accent also decides which text reads on it. */}
                        <span
                            className={ClassnameHelper.join(
                                'relative',
                                selected && `${accentClass} !bg-transparent`,
                            )}
                        >
                            {option.label}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}
