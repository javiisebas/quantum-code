'use client';

import { useMuted } from '@/platform/feedback/sound-preference';
import { useEffect } from 'react';

/** Reads `line` aloud when it changes, unless this device is muted or cannot speak. */
export function useNarrator(line: string, enabled: boolean): void {
    const muted = useMuted();
    useEffect(() => {
        if (!enabled || muted || !line || !('speechSynthesis' in window)) return;
        const utterance = new SpeechSynthesisUtterance(line);
        utterance.lang = 'es-ES';
        utterance.rate = 0.95;
        window.speechSynthesis.speak(utterance);
        return () => window.speechSynthesis.cancel();
    }, [line, enabled, muted]);
}
