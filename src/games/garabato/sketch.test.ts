import { describe, expect, it } from 'vitest';
import {
    decodeSketch,
    encodeSketch,
    fitSketch,
    MAX_SKETCH_LENGTH,
    pathOf,
    Point,
    SHEET,
    simplify,
    Stroke,
    tidyStroke,
} from './sketch';

const stroke = (points: Point[], color = 0, size = 0): Stroke => ({ color, size, points });

/** A scribble that no tolerance can turn into a straight line. */
const scribble = (length: number, seed: number): Stroke => {
    let value = seed;
    const random = () => (value = (value * 48271) % 2147483647) / 2147483647;
    return stroke(
        Array.from({ length }, () => ({
            x: Math.floor(random() * (SHEET + 1)),
            y: Math.floor(random() * (SHEET + 1)),
        })),
    );
};

describe('sketch codec', () => {
    it('brings back what was drawn, corners of the sheet included', () => {
        const drawn = [
            tidyStroke(
                stroke(
                    [
                        { x: 0, y: 0 },
                        { x: SHEET, y: SHEET },
                        { x: SHEET, y: 0 },
                    ],
                    6,
                    2,
                ),
            ),
            tidyStroke(stroke([{ x: 300, y: 12 }], 3, 1)),
        ];
        expect(decodeSketch(encodeSketch(drawn))).toEqual(drawn);
    });

    it('keeps the corners when it cuts a long line', () => {
        const { points } = tidyStroke(
            stroke([
                { x: 0, y: 0 },
                { x: 400, y: 10 },
                { x: 20, y: 300 },
            ]),
        );
        expect(points[0]).toEqual({ x: 0, y: 0 });
        expect(points).toContainEqual({ x: 400, y: 10 });
        expect(points.at(-1)).toEqual({ x: 20, y: 300 });
    });

    it('reads a blank sheet', () => {
        expect(encodeSketch([])).toBe('');
        expect(encodeSketch([stroke([])])).toBe('');
        expect(decodeSketch('')).toEqual([]);
    });

    it('rejects anything that is not a drawing', () => {
        const good = encodeSketch([stroke([{ x: 5, y: 5 }])]);
        for (const bad of [
            null,
            undefined,
            7,
            {},
            [good],
            good.slice(0, -1),
            `${good}A`,
            `${good}.`,
            `.${good}`,
            `${good}$$`,
            // Colour and size that do not exist.
            `H${good.slice(1)}`,
            `${good[0]}D${good.slice(2)}`,
            // Starts off the sheet.
            'AA__AA',
            // Walks off it.
            'AAAAAAAA',
            'A'.repeat(MAX_SKETCH_LENGTH + 2),
        ]) {
            expect(decodeSketch(bad)).toBeNull();
        }
    });
});

describe('simplify', () => {
    it('drops the points of a straight line and keeps a corner', () => {
        const line = Array.from({ length: 50 }, (_, i) => ({ x: i, y: i }));
        expect(simplify(line, 1)).toEqual([line[0], line[49]]);
        const corner = [...line, { x: 49, y: 100 }];
        expect(simplify(corner, 1)).toEqual([line[0], line[49], { x: 49, y: 100 }]);
    });

    it('keeps a closed line from collapsing', () => {
        const loop = [
            { x: 0, y: 0 },
            { x: 100, y: 0 },
            { x: 100, y: 100 },
            { x: 0, y: 0 },
        ];
        expect(simplify(loop, 2)).toEqual(loop);
    });
});

describe('fitSketch', () => {
    it('does not touch a drawing that fits', () => {
        const drawn = [tidyStroke(scribble(20, 7))];
        expect(fitSketch(drawn)).toBe(encodeSketch(drawn));
    });

    it('always ends within the limit, with a drawing that can be read', () => {
        const huge = [
            Array.from({ length: 80 }, (_, i) => scribble(60, i + 1)),
            [scribble(5_000, 3)],
            Array.from({ length: 4_000 }, (_, i) => stroke([{ x: i % 500, y: 9 }])),
        ];
        for (const strokes of huge) {
            const fitted = fitSketch(strokes);
            expect(fitted.length).toBeLessThanOrEqual(MAX_SKETCH_LENGTH);
            expect(decodeSketch(fitted)?.length).toBeGreaterThan(0);
        }
    });
});

describe('pathOf', () => {
    it('paints a tap, a line and a curve', () => {
        const [a, b, c] = [
            { x: 1, y: 2 },
            { x: 3, y: 4 },
            { x: 5, y: 8 },
        ];
        expect(pathOf([])).toBe('');
        expect(pathOf([a])).toBe('M1 2h0.01');
        expect(pathOf([a, b])).toBe('M1 2L3 4');
        expect(pathOf([a, b, c])).toBe('M1 2Q3 4 4 6L5 8');
    });
});
