import { describe, expect, it } from 'vitest';
import type { LivePlayer } from '../_shared/live/live-session';
import { chispasContent, MAX_PROMPT_LENGTH, parsePrompt } from './content';
import {
    Answer,
    Ballots,
    buildAnswers,
    cleanAnswer,
    createGame,
    Deal,
    Game,
    leaders,
    MAX_ANSWER_LENGTH,
    ownAnswer,
    phaseNonce,
    picksNeeded,
    rankOf,
    readCheer,
    readVote,
    readWrite,
    reducer,
    revealBeats,
    revealLength,
    reviveGame,
    rollDeal,
    Rules,
    rulesFrom,
    scoreRound,
    standings,
    stepOf,
    VOTE_SECONDS,
} from './domain';
import { chispasManifest, OFF, PLAYER_SLOT, SETTING } from './manifest';

const RULES: Rules = { rounds: 3, writeSeconds: 60 };

const table = (count: number): LivePlayer[] =>
    Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: `J${i + 1}` }));

const deal = (template = 'Un reto', pick = 0): Deal => ({ nonce: 'n', template, pick });

/** One answer per seat, whose id is the seat's position. */
const answersOf = (...seats: number[][]): Answer[] =>
    seats.map((authors, id) => ({ id, text: `r${id}`, seats: authors }));

const newGame = (count = 4, rules = RULES): Game => createGame(table(count), rules, deal(), 1_000);

const toVote = (game: Game): Game =>
    reducer(game, {
        type: 'closeWrite',
        answers: answersOf(...game.players.map(({ seat }) => [seat])),
        now: 2_000,
    });

const toReveal = (game: Game, ballots: Ballots): Game =>
    reducer(toVote(game), { type: 'closeVote', ballots, now: 3_000 });

const nextRound = (game: Game, dealt = deal()): Game =>
    reducer(game, { type: 'next', deal: dealt, now: 4_000 });

describe('answers', () => {
    it('merges the same joke told by several people, and keeps every author', () => {
        const answers = buildAnswers(table(4), {
            1: '¡El Jamón!',
            2: 'el  jamon',
            3: 'Otra cosa',
            4: '   ',
        });
        expect(answers).toHaveLength(2);
        expect(answers.map(({ id }) => id)).toEqual([0, 1]);
        const merged = answers.find(({ seats }) => seats.length === 2);
        expect(merged?.seats).toEqual([1, 2]);
        expect(ownAnswer(answers, 1)).toBe(ownAnswer(answers, 2));
        expect(ownAnswer(answers, 4)).toBeNull();
    });

    it('does not take an ñ for an n, nor one emoji for another', () => {
        expect(buildAnswers(table(2), { 1: 'mi año', 2: 'mi ano' })).toHaveLength(2);
        expect(buildAnswers(table(2), { 1: '😂', 2: '🔥' })).toHaveLength(2);
    });

    it('tidies the text and treats what cannot be seen as blank', () => {
        expect(cleanAnswer('  hola \n  mundo ')).toBe('hola mundo');
        expect(cleanAnswer(' \u200b ')).toBe('');
        expect(cleanAnswer('x'.repeat(500))).toHaveLength(MAX_ANSWER_LENGTH);
    });
});

describe('scoring', () => {
    const byId = (result: ReturnType<typeof scoreRound>, id: number) =>
        result.find((answer) => answer.id === id);

    it('pays 100 a vote with a small table, and shows the best last', () => {
        const result = scoreRound(
            table(4),
            answersOf([1], [2], [3], [4]),
            { 1: [1], 2: [0], 3: [1], 4: [0] },
            1,
        );
        expect(result.map(({ points }) => points)).toEqual([0, 0, 200, 200]);
        expect(byId(result, 0)?.votes).toEqual([
            { seat: 2, points: 100 },
            { seat: 4, points: 100 },
        ]);
    });

    it('from six players on, the first choice is worth two votes and the second one', () => {
        const result = scoreRound(
            table(6),
            answersOf([1], [2], [3], [4], [5], [6]),
            { 1: [1, 2], 2: [2, 3] },
            1,
        );
        expect(byId(result, 1)?.points).toBe(200);
        expect(byId(result, 2)?.points).toBe(300);
        expect(byId(result, 3)?.points).toBe(100);
    });

    it('never counts a vote for your own answer', () => {
        const result = scoreRound(table(3), answersOf([1], [2], [3]), { 1: [0] }, 1);
        expect(result.every(({ points }) => points === 0)).toBe(true);
    });

    it('splits the points among the authors of a shared answer', () => {
        const result = scoreRound(table(5), answersOf([1, 2], [3], [4], [5]), { 3: [0] }, 1);
        expect(byId(result, 0)).toMatchObject({ points: 100, gained: 50 });
    });

    it('gives the spark when everybody else prefers the same one', () => {
        const answers = answersOf([1], [2], [3], [4]);
        const all = scoreRound(table(4), answers, { 1: [1], 2: [0], 3: [0], 4: [0] }, 1);
        expect(byId(all, 0)).toMatchObject({ spark: true, points: 500 });
        const almost = scoreRound(table(4), answers, { 2: [0], 3: [0], 4: [1] }, 1);
        expect(almost.some(({ spark }) => spark)).toBe(false);
        const three = scoreRound(table(3), answersOf([1], [2], [3]), { 2: [0], 3: [0] }, 1);
        expect(three.some(({ spark }) => spark)).toBe(false);
    });

    it('doubles everything in the last round, the bonus too', () => {
        const ballots = { 2: [0], 3: [0], 4: [0] };
        const result = scoreRound(table(4), answersOf([1], [2], [3], [4]), ballots, 2);
        expect(byId(result, 0)?.points).toBe(1_000);
    });
});

describe('a round', () => {
    it('goes from writing to voting to the reveal, each with its own deadline', () => {
        const writing = newGame();
        expect(writing.endsAt).toBe(61_000);
        const voting = toVote(writing);
        expect(voting.phase).toBe('vote');
        expect(voting.endsAt).toBe(2_000 + VOTE_SECONDS * 1_000);
        const shown = toReveal(writing, { 1: [1], 2: [0], 3: [0], 4: [0] });
        expect(shown.phase).toBe('reveal');
        expect(shown.scores).toEqual({ 1: 500, 2: 100, 3: 0, 4: 0 });
        expect(shown.best).toMatchObject({ text: 'r0', worth: 500 });
        expect(toVote(newGame(4, { rounds: 3, writeSeconds: 0 })).endsAt).toBeNull();
    });

    it('skips the vote when there is nothing to choose between', () => {
        const alone = reducer(newGame(), { type: 'closeWrite', answers: answersOf([2]), now: 0 });
        expect(alone.phase).toBe('reveal');
        expect(alone.scores).toEqual({ 2: 100 });
        expect(alone.best).toBeNull();
        const nobody = reducer(newGame(), { type: 'closeWrite', answers: [], now: 0 });
        expect(nobody.phase).toBe('reveal');
        expect(nextRound(nobody).round).toBe(2);
    });

    it('stops waiting for whoever sat out a whole round, until they are back', () => {
        const voting = reducer(newGame(), {
            type: 'closeWrite',
            answers: answersOf([1], [2]),
            now: 0,
        });
        const shown = reducer(voting, { type: 'closeVote', ballots: { 3: [0] }, now: 0 });
        expect(shown.away).toEqual([4]);
        expect(toReveal(nextRound(shown), {}).away).toEqual([]);
        const alone = (seat: number) =>
            reducer(nextRound(shown), { type: 'closeWrite', answers: answersOf([seat]), now: 0 });
        expect(alone(4).away).toEqual([]);
        expect(alone(1).away).toEqual([4]);
    });

    it('changes a prompt without spending the round', () => {
        const game = newGame();
        const swapped = reducer(game, { type: 'swap', deal: deal('Otro'), now: 5_000 });
        expect(swapped).toMatchObject({ round: 1, prompt: 'Otro', turn: game.turn + 1 });
    });

    it('ends after the last round, and a rematch never reuses a channel', () => {
        let game = newGame();
        for (let round = 1; round < RULES.rounds; round++) game = nextRound(toReveal(game, {}));
        game = toReveal(game, { 2: [0] });
        expect(game.scores[1]).toBe(200);
        expect(nextRound(game)).toBe(game);
        const over = reducer(game, { type: 'end' });
        expect(over.phase).toBe('final');
        const again = reducer(over, { type: 'restart', deal: deal(), now: 0 });
        expect(again).toMatchObject({ phase: 'write', round: 1, scores: {}, best: null });
        expect(again.turn).toBeGreaterThan(over.turn);
    });

    it('ignores what arrives out of phase', () => {
        const game = newGame();
        expect(reducer(game, { type: 'closeVote', ballots: {}, now: 0 })).toBe(game);
        expect(reducer(game, { type: 'showAll' })).toBe(game);
        expect(reducer(game, { type: 'end' })).toBe(game);
    });
});

describe('prompts about somebody', () => {
    const about = `${PLAYER_SLOT} y otra vez ${PLAYER_SLOT}`;

    it('puts a name in every gap, and never the same person twice running', () => {
        const first = createGame(table(3), RULES, deal(about, 0), 0);
        expect(first).toMatchObject({ prompt: 'J1 y otra vez J1', target: 1 });
        const plain = reducer(first, { type: 'swap', deal: deal(), now: 0 });
        expect(plain).toMatchObject({ target: null, lastTarget: 1 });
        for (const pick of [0, 0.4, 0.999, 1]) {
            const next = reducer(plain, { type: 'swap', deal: deal(about, pick), now: 0 });
            expect(next.target).not.toBe(1);
            expect(next.prompt).not.toContain(PLAYER_SLOT);
        }
    });
});

describe('the reveal', () => {
    it('goes from the ones without votes to the best, whose author comes last', () => {
        const result = scoreRound(
            table(5),
            answersOf([1], [2], [3], [4], [5]),
            { 1: [1], 2: [0], 3: [0], 4: [0], 5: [1] },
            1,
        );
        const beats = revealBeats(result);
        expect(beats[0]).toMatchObject({ ids: [2, 3, 4], authors: true, winners: false });
        expect(beats.at(-1)).toMatchObject({ ids: [0], authors: true, winners: true });
        expect(beats.map(({ at }) => at)).toEqual(beats.map(({ at }) => at).sort((a, b) => a - b));
    });

    it('stays short with a full table, and has nothing to stage without answers', () => {
        const seats = table(10).map(({ seat }) => [seat]);
        const ballots = Object.fromEntries(table(10).map(({ seat }) => [seat, [seat % 10, 0]]));
        const beats = revealBeats(scoreRound(table(10), answersOf(...seats), ballots, 1));
        expect(revealLength(beats)).toBeLessThan(25_000);
        expect(revealBeats([])).toEqual([]);
    });
});

describe('phone input', () => {
    const answers = answersOf([1], [2], [3]);

    it('believes only what belongs to this phase', () => {
        const nonce = phaseNonce(newGame());
        expect(phaseNonce(toVote(newGame()))).not.toBe(nonce);
        expect(readWrite({ nonce, text: ' a ', done: true }, nonce)).toEqual({
            nonce,
            text: 'a',
            done: true,
        });
        expect(readWrite({ nonce, text: '  ', done: true }, nonce)?.done).toBe(false);
        expect(readWrite({ nonce: 'x', text: 'a' }, nonce)).toBeNull();
        expect(readWrite(null, nonce)).toBeNull();
        expect(readCheer({ nonce, emoji: 99, count: 1 }, nonce)).toBeNull();
        expect(readCheer({ nonce, emoji: 0, count: 1 }, nonce)?.count).toBe(1);
    });

    it('keeps only real choices, in order and never your own', () => {
        const picks = (sent: unknown, players = 6) =>
            readVote({ nonce: 'n', picks: sent }, 'n', answers, 0, players)?.picks;
        expect(picks([2, 1])).toEqual([2, 1]);
        expect(picks([0, 2, 2, 7, 'x', 1])).toEqual([2, 1]);
        expect(picks([2, 1], 5)).toEqual([2]);
        expect(picks('no')).toBeUndefined();
    });

    it('asks for no more votes than there are answers to choose from', () => {
        expect(picksNeeded(5, answers, 0)).toBe(1);
        expect(picksNeeded(6, answers, 0)).toBe(2);
        expect(picksNeeded(6, answersOf([1], [2]), 0)).toBe(1);
        expect(picksNeeded(6, answersOf([1], [2]), null)).toBe(2);
    });

    it('gives each step a channel within the session’s range', () => {
        const steps = [1, 2, 3].flatMap((turn) =>
            (['write', 'vote', 'reveal'] as const).map((phase) => stepOf(turn, phase)),
        );
        expect(new Set(steps).size).toBe(steps.length);
        expect(stepOf(5_000, 'reveal')).toBeLessThan(1_000);
    });
});

describe('standings', () => {
    it('shares the place on a tie, and has no leader without points', () => {
        const board = standings({ players: table(3), scores: { 1: 100, 2: 100, 3: 300 } });
        expect(board.map(({ seat }) => seat)).toEqual([3, 1, 2]);
        expect(rankOf(board, 2)).toBe(2);
        expect(leaders(board).map(({ seat }) => seat)).toEqual([3]);
        expect(leaders(standings({ players: table(3), scores: {} }))).toEqual([]);
    });
});

describe('rules', () => {
    it('reads the settings, with off as no limit', () => {
        const read = (rounds: string, clock: string) =>
            rulesFrom({ choice: (id) => (id === SETTING.rounds ? rounds : clock) });
        expect(read('5', '45')).toEqual({ rounds: 5, writeSeconds: 45 });
        expect(read('7', OFF)).toEqual({ rounds: 7, writeSeconds: 0 });
    });
});

describe('reviveGame', () => {
    const shown = toReveal(newGame(), { 1: [1], 2: [0], 3: [0], 4: [0] });

    it('brings back every phase exactly as it was', () => {
        const over: Game = { ...shown, phase: 'final' };
        for (const game of [newGame(), toVote(newGame()), shown, over]) {
            expect(reviveGame(JSON.parse(JSON.stringify(game)))).toEqual(game);
        }
    });

    it('trusts nothing that does not add up', () => {
        for (const broken of [
            null,
            'x',
            {},
            { ...shown, phase: 'lobby' },
            { ...shown, players: [] },
            { ...shown, result: [] },
            { ...shown, scores: { 9: 100 } },
            { ...shown, target: 9 },
            { ...shown, rules: { rounds: 0, writeSeconds: 0 } },
            { ...shown, endsAt: 'mañana' },
            { ...toVote(newGame()), answers: [] },
            { ...newGame(), prompt: '' },
        ]) {
            expect(reviveGame(broken)).toBeNull();
        }
    });
});

describe('the deck', () => {
    const all = Object.values(chispasContent.packs).flat();

    it('has a pack for each one the manifest offers', () => {
        const offered = (chispasManifest.packs ?? []).map((pack) => pack.id);
        expect(Object.keys(chispasContent.packs)).toEqual(offered);
        for (const pack of Object.values(chispasContent.packs)) {
            expect(pack.length).toBeGreaterThanOrEqual(chispasContent.minItems);
        }
    });

    it('has 260 prompts or more, none repeated and all readable as a line', () => {
        expect(all.length).toBeGreaterThanOrEqual(260);
        expect(new Set(all.map(chispasContent.idOf)).size).toBe(all.length);
        for (const prompt of all) expect(parsePrompt(prompt)).toBe(prompt);
    });

    it('names somebody in every prompt about the table, and only there', () => {
        for (const [id, pack] of Object.entries(chispasContent.packs)) {
            for (const prompt of pack) {
                expect(prompt.includes(PLAYER_SLOT)).toBe(id === 'vosotros');
            }
        }
    });

    it('takes the host’s own prompts, and only usable ones', () => {
        expect(parsePrompt('  Lo que haría { Jugador }  ')).toBe(`Lo que haría ${PLAYER_SLOT}`);
        expect(parsePrompt('Lo que haría {nombre}')).toBeNull();
        expect(parsePrompt('Uf')).toBeNull();
        expect(parsePrompt('x'.repeat(MAX_PROMPT_LENGTH + 1))).toBeNull();
    });

    it('deals the prompt it is given', () => {
        expect(rollDeal(['Un reto'])).toMatchObject({ template: 'Un reto' });
    });
});
