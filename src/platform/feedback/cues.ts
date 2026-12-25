/**
 * What each moment of a game sounds and feels like. Pure data: `player.ts` turns it into Web
 * Audio. Soft waves, short notes and one family of pitches (C major), because this plays in a
 * living room with people talking over it.
 */
export type FeedbackCue = 'tap' | 'lock' | 'turn' | 'tick' | 'reveal' | 'success' | 'fail' | 'boom';

export interface Note {
    wave: 'sine' | 'triangle' | 'noise';
    /** Hz. For `noise`, the cut-off of its low-pass filter. */
    from: number;
    /** Glides here by the end of the note; a flat note when missing. */
    to?: number;
    /** Seconds after the cue starts. */
    at: number;
    /** Seconds. */
    length: number;
    /** Peak level, 0 to 1, before the master volume. */
    level: number;
}

interface Cue {
    notes: Note[];
    /** Vibration pattern in ms (on, off, on…); empty for none. */
    vibrate: number[];
}

const E4 = 329.63;
const C4 = 261.63;
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

export const CUES: Record<FeedbackCue, Cue> = {
    tap: {
        notes: [{ wave: 'sine', from: 620, to: 480, at: 0, length: 0.05, level: 0.18 }],
        vibrate: [8],
    },
    lock: {
        notes: [
            { wave: 'triangle', from: C5, at: 0, length: 0.08, level: 0.25 },
            { wave: 'triangle', from: G5, at: 0.07, length: 0.14, level: 0.25 },
        ],
        vibrate: [25],
    },
    turn: {
        notes: [
            { wave: 'sine', from: G5, at: 0, length: 0.18, level: 0.35 },
            { wave: 'sine', from: C6, at: 0.14, length: 0.35, level: 0.35 },
        ],
        vibrate: [60, 60, 60],
    },
    tick: {
        notes: [{ wave: 'sine', from: 880, at: 0, length: 0.035, level: 0.14 }],
        vibrate: [],
    },
    reveal: {
        notes: [
            { wave: 'triangle', from: C4, to: C5, at: 0, length: 0.28, level: 0.2 },
            { wave: 'sine', from: E5, at: 0.24, length: 0.4, level: 0.28 },
        ],
        vibrate: [30],
    },
    success: {
        notes: [
            { wave: 'triangle', from: C5, at: 0, length: 0.14, level: 0.28 },
            { wave: 'triangle', from: E5, at: 0.09, length: 0.14, level: 0.28 },
            { wave: 'triangle', from: G5, at: 0.18, length: 0.14, level: 0.28 },
            { wave: 'sine', from: C6, at: 0.27, length: 0.45, level: 0.3 },
        ],
        vibrate: [30, 40, 60],
    },
    fail: {
        notes: [
            { wave: 'triangle', from: E4, at: 0, length: 0.18, level: 0.3 },
            { wave: 'triangle', from: C4, to: 246.94, at: 0.16, length: 0.36, level: 0.3 },
        ],
        vibrate: [90],
    },
    boom: {
        notes: [
            { wave: 'noise', from: 1400, to: 60, at: 0, length: 0.8, level: 0.7 },
            { wave: 'sine', from: 130, to: 36, at: 0, length: 0.7, level: 0.8 },
        ],
        vibrate: [220, 40, 120],
    },
};
