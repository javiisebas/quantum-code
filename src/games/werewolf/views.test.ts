import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { EITHERS, TALE_COUNTS, taleOf, werewolfContent } from './content';
import { type Answers, createGame, type Game, NO_ANSWERS, reducer, type Rules } from './domain';
import { werewolfManifest } from './manifest';
import type { Role } from './roles';
import { publicStateOf, secretsOf } from './views';

const ROLES: Role[] = ['lobo', 'lobo', 'vidente', 'bruja', 'cazador', 'cupido', 'aldeano'];
const NAMES = ['Ana', 'Bea', 'Carlos', 'Dani', 'Eva', 'Fran', 'Gema'];
const players: LivePlayer[] = NAMES.map((name, index) => ({ seat: index + 1, name }));
const RULES: Rules = {
    wolves: null,
    specials: { vidente: true, bruja: true, cazador: true, cupido: true },
    debateSeconds: 180,
    calmStart: false,
    runoff: true,
    reveal: true,
};

const start = (rules: Partial<Rules> = {}): Game =>
    createGame(
        players,
        { ...RULES, ...rules },
        {
            seed: 3,
            roles: Object.fromEntries(ROLES.map((role, index) => [index + 1, role])),
        },
    );
const close = (game: Game, answers: Partial<Answers> = {}): Game =>
    reducer(game, {
        type: 'close',
        step: game.step,
        answers: { ...NO_ANSWERS, ...answers },
        roll: 0,
        question: '¿Quién ronca?',
        now: 0,
    });
const show = (game: Game, answers: Partial<Answers> = {}) =>
    publicStateOf(game, { ...NO_ANSWERS, ...answers }, (step) => 1_000 + step);
const secrets = (game: Game, answers: Partial<Answers> = {}) =>
    secretsOf(game, { ...NO_ANSWERS, ...answers });

const NIGHT_PICKS = { 1: [7], 2: [7], 3: [1], 4: [5], 6: [3, 4] };

describe('what the room sees', () => {
    it('is the same whoever has answered at night', () => {
        const night = close(start());
        const one = show(night, { done: [1, 2, 3], picks: { 1: [7], 2: [7], 3: [1] } });
        const other = show(night, { done: [4, 5, 7], picks: { 4: [1], 5: [1], 7: [1] } });
        expect(one).toEqual(other);
        expect(one.ready).toBe(3);
        expect(one.done).toEqual([]);
        expect(one.roles).toEqual({});
    });

    it('keeps the count open while the pack is split', () => {
        const night = close(start());
        const done = night.alive;
        expect(show(night, { done, picks: { 1: [7], 2: [5] } }).ready).toBe(6);
        expect(show(night, { done, picks: { 1: [7], 2: [7] } }).ready).toBe(7);
    });

    it('does not say who was attacked, looked at or in love before dawn', () => {
        const quiet = show(close(close(start())));
        const busy = show(close(close(start()), { picks: { 1: [7], 3: [1], 6: [3, 4] } }));
        expect(busy).toEqual(quiet);
    });

    it('does not tell a poisoning from an attack', () => {
        const dawn = close(close(start()), { picks: NIGHT_PICKS });
        const morning = show(close(dawn, { dawn: { 4: { kind: 'poison', target: 5 } } }));
        expect(morning.fallen).toEqual([
            { seat: 5, cause: 'night' },
            { seat: 7, cause: 'night' },
        ]);
        expect(morning.roles).toEqual({ 5: 'cazador', 7: 'aldeano' });
    });

    it('hides the cards when the table plays blind, until the end', () => {
        const dawn = close(close(start({ reveal: false })), { picks: NIGHT_PICKS });
        const morning = close(dawn);
        expect(show(morning).roles).toEqual({});
        expect(show(morning).story).toEqual([]);
        const last = [1, 2].reduce<Game>(
            (game, seat) => reducer(game, { type: 'leave', seat }),
            close(morning),
        );
        const end = show(last);
        expect(end.winner).toBe('village');
        expect(end.winners).toEqual([3, 4, 5, 6, 7]);
        expect(Object.keys(end.roles)).toHaveLength(7);
        expect(end.story[0].lines.join(' ')).toContain('Los lobos fueron a por Gema');
    });
});

describe('what each phone sees', () => {
    it('knows only its own card', () => {
        const night = close(start());
        const all = secrets(night, { picks: NIGHT_PICKS });
        expect(all[7]).toMatchObject({ role: 'aldeano', pack: [], seen: [], ghost: null });
        expect(all[7]).toMatchObject({ prey: null, packVotes: {}, lover: null });
        expect(all[1]).toMatchObject({ pack: [2], packVotes: { 2: 7 }, mine: [7] });
        expect(all[3].packVotes).toEqual({});
    });

    it('brings the news before dawn to whoever earned them', () => {
        const dawn = close(close(start()), { picks: NIGHT_PICKS });
        const all = secrets(dawn);
        expect(all[3].seen).toEqual([{ seat: 1, role: 'lobo', night: 1 }]);
        expect(all[3].lover).toBe(4);
        expect(all[4]).toMatchObject({ prey: 7, lover: 3, task: 'potion' });
        expect(all[1].prey).toBe(7);
        expect(all[7].prey).toBeNull();
    });

    it('opens everything to whoever is out, but not to a hunter about to shoot', () => {
        const dawn = close(close(start()), { picks: { 1: [5], 2: [5] } });
        const morning = close(dawn);
        expect(secrets(morning)[5].ghost).toBeNull();
        const debate = close(close(close(morning), { votes: { 5: 7 } }));
        expect(debate.phase).toBe('debate');
        expect(secrets(debate)[5].ghost?.roles).toEqual(debate.roles);
        expect(secrets(debate)[3].ghost).toBeNull();
    });
});

describe('the content', () => {
    const questions = Object.values(werewolfContent.packs).flat();

    it('has a deck for every pack, big enough on its own and with no repeats', () => {
        expect(Object.keys(werewolfContent.packs)).toEqual(
            werewolfManifest.packs?.map((pack) => pack.id),
        );
        for (const pack of Object.values(werewolfContent.packs)) {
            expect(pack.length).toBeGreaterThanOrEqual(werewolfContent.minItems);
        }
        expect(new Set(questions.map(werewolfContent.idOf)).size).toBe(questions.length);
        expect(new Set(EITHERS.map(({ text }) => text)).size).toBe(EITHERS.length);
    });

    it('tells at least 25 different mornings', () => {
        const { quiet, one, many } = TALE_COUNTS;
        expect(quiet + one + many).toBeGreaterThanOrEqual(25);
    });

    it('names everybody it has to and leaves no gaps', () => {
        for (let day = 0; day < TALE_COUNTS.many; day++) {
            expect(taleOf('many', 0, day, ['Ana', 'Bea'])).toContain('Ana y Bea');
        }
        for (let day = 0; day < TALE_COUNTS.one; day++) {
            const tale = taleOf('one', 0, day, ['Ana']);
            expect(tale).toContain('Ana');
            expect(tale).not.toContain('{');
        }
    });

    it('takes a question per line and rejects the rest', () => {
        const parse = werewolfContent.custom?.parseLine;
        expect(parse?.('  ¿Quién ronca?  ')).toBe('¿Quién ronca?');
        expect(parse?.('¿?')).toBeNull();
        expect(parse?.('a'.repeat(91))).toBeNull();
    });
});
