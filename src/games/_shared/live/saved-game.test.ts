import { describe, expect, it, vi } from 'vitest';
import { bucketsOf, isLobbyState, LOBBY_STATE, nextEpoch, ROSTER_ROUND } from './live-session';
import { createGameRecorder, isRecentGame, readSavedGame, SAVED_GAME_VERSION } from './saved-game';

const NOW = 1_000_000_000;
const HOUR = 3_600_000;
const saved = {
    version: SAVED_GAME_VERSION,
    code: 123456,
    epoch: 3,
    savedAt: NOW - HOUR,
    players: [{ seat: 1, name: 'Ana' }],
    hostSeat: { seat: 1, token: 't', name: 'Ana' },
    engine: { phase: 'guess' },
};
const read = (raw: unknown) => readSavedGame(raw, { code: 123456, now: NOW });

describe('readSavedGame', () => {
    it('brings back a good one, through JSON as storage does', () => {
        expect(read(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    });

    it('forgets it after six hours, and in any other room', () => {
        expect(read({ ...saved, savedAt: NOW - 6 * HOUR })).not.toBeNull();
        expect(read({ ...saved, savedAt: NOW - 6 * HOUR - 1 })).toBeNull();
        expect(readSavedGame(saved, { code: 654321, now: NOW })).toBeNull();
    });

    it('rejects anything damaged', () => {
        for (const raw of [
            null,
            'x',
            {},
            { ...saved, version: 0 },
            { ...saved, epoch: 0 },
            { ...saved, epoch: '3' },
            { ...saved, savedAt: undefined },
            { ...saved, players: [] },
            { ...saved, players: [{ seat: 'a', name: 'Ana' }] },
            { ...saved, engine: null },
        ]) {
            expect(read(raw)).toBeNull();
        }
    });

    it('keeps the game but not a host seat it cannot use', () => {
        expect(read({ ...saved, hostSeat: { seat: 1 } })?.hostSeat).toBeNull();
    });

    it('tells a reload from another evening', () => {
        const back = { ...saved, version: SAVED_GAME_VERSION } as const;
        expect(isRecentGame({ ...back, savedAt: NOW - 60_000 }, NOW)).toBe(true);
        expect(isRecentGame(back, NOW)).toBe(false);
    });
});

describe('createGameRecorder', () => {
    const setup = () => {
        const calls = { write: vi.fn(), clear: vi.fn(), onRematch: vi.fn(), onEnd: vi.fn() };
        return { calls, recorder: createGameRecorder(calls) };
    };

    it('does not bring a finished game back when its last state is saved again', () => {
        const { calls, recorder } = setup();
        const final = { phase: 'final' };
        recorder.save(final);
        recorder.finish({ players: 3 });
        recorder.save(final);
        recorder.finish({ players: 3 });
        expect(calls.write).toHaveBeenCalledTimes(1);
        expect(calls.clear).toHaveBeenCalledTimes(1);
        expect(calls.onEnd).toHaveBeenCalledExactlyOnceWith({ players: 3 });
    });

    it('saves a rematch again', () => {
        const { calls, recorder } = setup();
        recorder.save({ phase: 'final' });
        recorder.finish();
        recorder.save({ phase: 'setup' });
        expect(calls.onRematch).toHaveBeenCalledTimes(1);
        expect(calls.write).toHaveBeenLastCalledWith({ phase: 'setup' });
    });
});

describe('buckets', () => {
    it('never repeats across games nor touches the roster', () => {
        const [first, second] = [bucketsOf(nextEpoch(null)), bucketsOf(nextEpoch(1))];
        expect(first(999)).toBeLessThan(second(0));
        expect(first(0)).toBeGreaterThan(ROSTER_ROUND);
    });

    it('starts over from an unreadable epoch', () => {
        for (const raw of [null, undefined, '4', -1, 0, Number.NaN, 1.5, 999]) {
            expect(nextEpoch(raw)).toBe(1);
        }
    });
});

describe('isLobbyState', () => {
    it('only matches the lobby', () => {
        expect(isLobbyState(LOBBY_STATE)).toBe(true);
        expect(isLobbyState({ phase: 'setup', players: [] })).toBe(false);
        expect(isLobbyState(null)).toBe(false);
    });
});
