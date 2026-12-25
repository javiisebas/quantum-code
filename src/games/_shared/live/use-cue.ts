'use client';

import { feedback } from '@/platform/feedback';
import { useEffect } from 'react';

/**
 * Plays `cue` when `when` turns true, and again when `key` changes while it still is: `key` names
 * the turn. A phone should only sound for what concerns its player, or a table of ten is a choir.
 */
export function useCue(
    cue: Parameters<typeof feedback>[0],
    when: boolean,
    key: string | number,
): void {
    useEffect(() => {
        if (when) feedback(cue);
    }, [cue, when, key]);
}
