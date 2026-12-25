'use client';

import { KeyboardEvent, useRef } from 'react';

export interface RadioItem<T> {
    value: T;
    disabled?: boolean;
}

/** Where a key moves the selection to, or null when the key means nothing here. */
export function radioTarget<T>(items: RadioItem<T>[], current: T, key: string): T | null {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) return null;
    if (key === 'Home') return enabled[0].value;
    if (key === 'End') return enabled[enabled.length - 1].value;

    const step =
        key === 'ArrowRight' || key === 'ArrowDown'
            ? 1
            : key === 'ArrowLeft' || key === 'ArrowUp'
              ? -1
              : 0;
    if (step === 0) return null;
    const index = enabled.findIndex((item) => item.value === current);
    if (index === -1) return enabled[0].value;
    return enabled[(index + step + enabled.length) % enabled.length].value;
}

/**
 * The keyboard contract of a `radiogroup` made of buttons: one tab stop (the chosen option, or the
 * first available), and arrows that move and choose at once, as native radios do. Returns the
 * props for each option's `<button>`.
 */
export function useRadioGroup<T extends string | number>({
    items,
    value,
    onChange,
}: {
    items: RadioItem<T>[];
    value: T | null;
    onChange: (value: T) => void;
}) {
    const nodes = useRef(new Map<T, HTMLButtonElement>());
    const enabled = items.filter((item) => !item.disabled);
    const tabStop = (enabled.find((item) => item.value === value) ?? enabled[0])?.value;

    const choose = (next: T) => {
        if (next !== value) onChange(next);
    };

    return (item: RadioItem<T>) => ({
        type: 'button' as const,
        role: 'radio' as const,
        'aria-checked': item.value === value,
        disabled: item.disabled ?? false,
        tabIndex: item.value === tabStop ? 0 : -1,
        ref: (node: HTMLButtonElement | null) => {
            if (node) nodes.current.set(item.value, node);
            else nodes.current.delete(item.value);
        },
        onClick: () => choose(item.value),
        onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
            const next = radioTarget(items, item.value, event.key);
            if (next === null) return;
            event.preventDefault();
            nodes.current.get(next)?.focus();
            choose(next);
        },
    });
}
