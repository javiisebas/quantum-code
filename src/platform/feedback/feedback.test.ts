import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUES } from './cues';

const cues = Object.entries(CUES);

describe('CUES', () => {
    it.each(cues)('"%s" is short, soft and playable', (_, { notes, vibrate }) => {
        expect(notes.length).toBeGreaterThan(0);
        for (const note of notes) {
            expect(note.at).toBeGreaterThanOrEqual(0);
            expect(note.length).toBeGreaterThan(0.01);
            expect(note.at + note.length).toBeLessThanOrEqual(1);
            expect(note.level).toBeGreaterThan(0);
            expect(note.level).toBeLessThanOrEqual(0.8);
            // An exponential glide cannot start at or reach zero.
            expect(note.from).toBeGreaterThan(0);
            expect(note.to ?? note.from).toBeGreaterThan(0);
        }
        expect(vibrate.reduce((total, ms) => total + ms, 0)).toBeLessThanOrEqual(500);
    });
});

describe('feedback', () => {
    const vibrate = vi.fn(() => true);
    const contexts = vi.fn();
    const started = vi.fn();

    /** Just enough Web Audio to count what sounds. */
    class FakeContext {
        state = 'running';
        currentTime = 0;
        sampleRate = 8;
        destination = {};
        constructor() {
            contexts();
        }
        private node() {
            const param = {
                value: 0,
                setValueAtTime: () => {},
                exponentialRampToValueAtTime: () => {},
            };
            const node = {
                gain: param,
                frequency: param,
                connect: (next: unknown) => next,
                start: started,
                stop: () => {},
            };
            return node;
        }
        createGain = () => this.node();
        createOscillator = () => this.node();
        createBufferSource = () => this.node();
        createBiquadFilter = () => this.node();
        createBuffer = () => ({ getChannelData: () => new Float32Array(8) });
        resume = () => Promise.resolve();
    }

    const browser = ({ touched, audio = true }: { touched: boolean; audio?: boolean }) => {
        const storage = new Map<string, string>();
        vi.stubGlobal('window', {
            addEventListener: () => {},
            ...(audio ? { AudioContext: FakeContext } : {}),
        });
        vi.stubGlobal('document', { hidden: false });
        vi.stubGlobal('navigator', { vibrate, userActivation: { hasBeenActive: touched } });
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => storage.get(key) ?? null,
            setItem: (key: string, value: string) => storage.set(key, value),
        });
    };

    beforeEach(() => {
        vi.resetModules();
        vibrate.mockClear();
        contexts.mockClear();
        started.mockClear();
    });
    afterEach(() => vi.unstubAllGlobals());

    it('does nothing on the server', async () => {
        const { feedback } = await import('./feedback');
        expect(() => feedback('boom')).not.toThrow();
    });

    it('stays silent until the page has been touched', async () => {
        browser({ touched: false });
        const { feedback } = await import('./feedback');
        feedback('turn');
        expect(contexts).not.toHaveBeenCalled();
        expect(vibrate).not.toHaveBeenCalled();
    });

    it('plays every note and shares one context between cues', async () => {
        browser({ touched: true });
        const { feedback } = await import('./feedback');
        feedback('success');
        feedback('boom');
        expect(contexts).toHaveBeenCalledTimes(1);
        expect(started).toHaveBeenCalledTimes(CUES.success.notes.length + CUES.boom.notes.length);
        expect(vibrate).toHaveBeenCalledTimes(2);
    });

    it('neither sounds nor vibrates when muted, and remembers it', async () => {
        browser({ touched: true });
        const { setMuted } = await import('./sound-preference');
        setMuted(true);
        vi.resetModules();
        const { feedback } = await import('./feedback');
        feedback('boom');
        expect(started).not.toHaveBeenCalled();
        expect(vibrate).not.toHaveBeenCalled();
    });

    it('still vibrates where there is no Web Audio', async () => {
        browser({ touched: true, audio: false });
        const { feedback } = await import('./feedback');
        expect(() => feedback('lock')).not.toThrow();
        expect(vibrate).toHaveBeenCalledTimes(1);
    });
});
