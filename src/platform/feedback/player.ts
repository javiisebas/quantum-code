import { Note } from './cues';

/**
 * The page's one AudioContext and the synth on top of it. Browsers keep a context silent until
 * the person touches the page, so it is created on the first gesture and woken on later ones
 * (iOS puts it to sleep whenever the app goes to the background).
 */
const VOLUME = 0.5;
/** A cue that could not sound at once is dropped: a late tick or boom is worse than silence. */
const MAX_LATE_MS = 200;
const ATTACK_S = 0.006;
/** Exponential ramps cannot reach zero. */
const SILENCE = 0.0001;

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const;

let context: AudioContext | null = null;
let output: AudioNode | null = null;
let noise: AudioBuffer | null = null;

const createContext = (): AudioContext | null => {
    const legacy = window as Window & { webkitAudioContext?: typeof AudioContext };
    const Context = 'AudioContext' in window ? window.AudioContext : legacy.webkitAudioContext;
    return Context ? new Context() : null;
};

/** Create or wake the context. Only useful from a gesture, or once the page has had one. */
const wake = (): void => {
    try {
        context ??= createContext();
        if (context && context.state !== 'running') void context.resume().catch(() => {});
    } catch {
        // No audio on this device: the game goes on in silence.
    }
};

export const hasBeenTouched = (): boolean => navigator.userActivation?.hasBeenActive ?? false;

/** Start listening for the gesture that unlocks sound. Safe to import on the server. */
export const listenForGestures = (): void => {
    if (typeof window === 'undefined') return;
    for (const type of GESTURES) {
        window.addEventListener(type, wake, { capture: true, passive: true });
    }
};

const outputOf = (ctx: AudioContext): AudioNode => {
    if (output) return output;
    const volume = ctx.createGain();
    volume.gain.value = VOLUME;
    volume.connect(ctx.destination);
    output = volume;
    return volume;
};

const noiseOf = (ctx: AudioContext): AudioBuffer => {
    if (noise) return noise;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    noise = buffer;
    return buffer;
};

const glide = (param: AudioParam, { from, to }: Note, start: number, end: number): void => {
    param.setValueAtTime(from, start);
    if (to !== undefined) param.exponentialRampToValueAtTime(to, end);
};

const playNote = (ctx: AudioContext, note: Note, now: number): void => {
    const start = now + note.at;
    const end = start + note.length;

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.exponentialRampToValueAtTime(note.level, start + ATTACK_S);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, end);
    envelope.connect(outputOf(ctx));

    if (note.wave === 'noise') {
        const source = ctx.createBufferSource();
        source.buffer = noiseOf(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        glide(filter.frequency, note, start, end);
        source.connect(filter).connect(envelope);
        source.start(start);
        source.stop(end);
        return;
    }

    const oscillator = ctx.createOscillator();
    oscillator.type = note.wave;
    glide(oscillator.frequency, note, start, end);
    oscillator.connect(envelope);
    oscillator.start(start);
    oscillator.stop(end);
};

const playAll = (ctx: AudioContext, notes: Note[]): void => {
    const now = ctx.currentTime;
    for (const note of notes) playNote(ctx, note, now);
};

/** Play some notes now, or not at all. */
export const playNotes = (notes: Note[]): void => {
    // The game's code can load after the first gesture, which nobody was listening for then.
    if (!context && hasBeenTouched()) wake();
    const ctx = context;
    if (!ctx) return;

    if (ctx.state === 'running') {
        playAll(ctx, notes);
        return;
    }
    const asked = performance.now();
    void ctx
        .resume()
        .then(() => {
            if (performance.now() - asked <= MAX_LATE_MS) playAll(ctx, notes);
        })
        .catch(() => {});
};
