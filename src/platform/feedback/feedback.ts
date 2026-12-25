import { CUES, FeedbackCue } from './cues';
import { hasBeenTouched, listenForGestures, playNotes } from './player';
import { isMuted } from './sound-preference';

listenForGestures();

/**
 * Sound and vibration for one moment of a game. Fire and forget: it never throws, and does
 * nothing when the device is muted, the page is hidden or the browser cannot do it.
 */
export const feedback = (cue: FeedbackCue): void => {
    if (typeof window === 'undefined' || document.hidden || isMuted()) return;
    const { notes, vibrate } = CUES[cue];
    try {
        playNotes(notes);
        // Before the first gesture browsers refuse to vibrate, and complain in the console.
        if (vibrate.length > 0 && 'vibrate' in navigator && hasBeenTouched()) {
            navigator.vibrate(vibrate);
        }
    } catch {
        // Feedback is a garnish: whatever a browser objects to, the game goes on.
    }
};
