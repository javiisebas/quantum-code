/**
 * Garabato's drawings: strokes as vectors on a square sheet, and their wire format.
 *
 * A drawing is one short string, so it fits in an input, in the public state and in storage. Each
 * stroke is `<colour><size><first point><steps…>`, strokes are joined with dots, and every number
 * is one character of `ALPHABET` (two for the coordinates of the first point).
 */

/** Coordinates go from 0 to this, whatever the size of the screen it was drawn on. */
export const SHEET = 511;

export interface Point {
    x: number;
    y: number;
}

export interface Stroke {
    /** Index in `INKS`. */
    color: number;
    /** Index in `PEN_WIDTHS`. */
    size: number;
    points: Point[];
}

/** The sheet, and the inks that read on it: white and the arcade's accents. */
export const PAPER = '#111827';
export const INKS = [
    { name: 'Blanco', hex: '#ffffff' },
    { name: 'Rosa', hex: '#fb7185' },
    { name: 'Naranja', hex: '#fb923c' },
    { name: 'Amarillo', hex: '#fde047' },
    { name: 'Verde', hex: '#34d399' },
    { name: 'Azul', hex: '#22d3ee' },
    { name: 'Morado', hex: '#e879f9' },
] as const;

export const PEN_WIDTHS = [5, 11, 24] as const;

/** Under the 16 KB the server takes for an input, with room for the envelope. */
export const MAX_SKETCH_LENGTH = 12_000;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BASE = ALPHABET.length;
/** Longest step in one axis that fits in one character. */
const MAX_STEP = 31;
/** Hand tremor, in sheet units: anything closer than this to the line is not worth a point. */
const TREMOR = 1.5;

export const clampToSheet = (value: number): number =>
    Math.min(SHEET, Math.max(0, Math.round(value)));

const distanceToSegment = (point: Point, from: Point, to: Point): number => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const squared = dx * dx + dy * dy;
    const along = squared === 0 ? 0 : ((point.x - from.x) * dx + (point.y - from.y) * dy) / squared;
    const t = Math.min(1, Math.max(0, along));
    return Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy);
};

/** Ramer–Douglas–Peucker, with its own stack: a long scribble would overflow the call stack. */
export const simplify = (points: readonly Point[], tolerance: number): Point[] => {
    if (points.length < 3) return [...points];
    const keep = new Set([0, points.length - 1]);
    const pending: [number, number][] = [[0, points.length - 1]];
    for (let range = pending.pop(); range; range = pending.pop()) {
        const [from, to] = range;
        let farthest = -1;
        let distance = tolerance;
        for (let i = from + 1; i < to; i++) {
            const here = distanceToSegment(points[i], points[from], points[to]);
            if (here > distance) {
                farthest = i;
                distance = here;
            }
        }
        if (farthest === -1) continue;
        keep.add(farthest);
        pending.push([from, farthest], [farthest, to]);
    }
    return points.filter((_, index) => keep.has(index));
};

/** Cut long segments so that every step fits in the format. */
const cutSteps = (points: readonly Point[]): Point[] => {
    const out = points.slice(0, 1);
    for (let i = 1; i < points.length; i++) {
        const from = points[i - 1];
        const dx = points[i].x - from.x;
        const dy = points[i].y - from.y;
        const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_STEP);
        for (let step = 1; step <= steps; step++) {
            out.push({
                x: Math.round(from.x + (dx * step) / steps),
                y: Math.round(from.y + (dy * step) / steps),
            });
        }
    }
    return out;
};

/** A stroke fresh from the finger, as it will look on every other screen. */
export const tidyStroke = (stroke: Stroke, tolerance = TREMOR): Stroke => ({
    ...stroke,
    points: cutSteps(simplify(stroke.points, tolerance)),
});

const encodeStroke = ({ color, size, points }: Stroke): string => {
    const steps = cutSteps(points);
    const [first] = steps;
    let out = ALPHABET[color] + ALPHABET[size];
    for (const value of [first.x, first.y]) {
        out += ALPHABET[Math.floor(value / BASE)] + ALPHABET[value % BASE];
    }
    for (let i = 1; i < steps.length; i++) {
        out += ALPHABET[steps[i].x - steps[i - 1].x + MAX_STEP];
        out += ALPHABET[steps[i].y - steps[i - 1].y + MAX_STEP];
    }
    return out;
};

export const encodeSketch = (strokes: readonly Stroke[]): string =>
    strokes
        .filter((stroke) => stroke.points.length > 0)
        .map(encodeStroke)
        .join('.');

/**
 * The drawing within the size limit. A huge one first loses detail everywhere, which is hard to
 * notice, and only then its last strokes.
 */
export const fitSketch = (strokes: readonly Stroke[]): string => {
    let encoded = encodeSketch(strokes);
    for (let tolerance = TREMOR * 2; tolerance <= 24; tolerance *= 2) {
        if (encoded.length <= MAX_SKETCH_LENGTH) return encoded;
        const coarser = tolerance;
        encoded = encodeSketch(strokes.map((stroke) => tidyStroke(stroke, coarser)));
    }
    if (encoded.length <= MAX_SKETCH_LENGTH) return encoded;
    const cut = encoded.lastIndexOf('.', MAX_SKETCH_LENGTH);
    // A single endless stroke: the limit is even, so it falls between two steps.
    return encoded.slice(0, cut === -1 ? MAX_SKETCH_LENGTH : cut);
};

const decodeStroke = (text: string): Stroke | null => {
    // Colour, size, two coordinates of two characters, and then steps in pairs.
    if (text.length < 6 || text.length % 2 !== 0) return null;
    const values = Array.from(text, (character) => ALPHABET.indexOf(character));
    if (values.includes(-1)) return null;
    const [color, size, xHigh, xLow, yHigh, yLow] = values;
    if (color >= INKS.length || size >= PEN_WIDTHS.length) return null;
    let x = xHigh * BASE + xLow;
    let y = yHigh * BASE + yLow;
    if (x > SHEET || y > SHEET) return null;
    const points: Point[] = [{ x, y }];
    for (let i = 6; i < values.length; i += 2) {
        x += values[i] - MAX_STEP;
        y += values[i + 1] - MAX_STEP;
        if (x < 0 || y < 0 || x > SHEET || y > SHEET) return null;
        points.push({ x, y });
    }
    return { color, size, points };
};

/** The strokes of a drawing, `[]` for a blank sheet, or null when it is not one of ours. */
export const decodeSketch = (value: unknown): Stroke[] | null => {
    if (typeof value !== 'string' || value.length > MAX_SKETCH_LENGTH) return null;
    if (value === '') return [];
    const strokes: Stroke[] = [];
    for (const text of value.split('.')) {
        const stroke = decodeStroke(text);
        if (!stroke) return null;
        strokes.push(stroke);
    }
    return strokes;
};

/** SVG path of a stroke: a curve through the middle of each step, so corners come out soft. */
export const pathOf = (points: readonly Point[]): string => {
    const [first] = points;
    if (!first) return '';
    // A tap is a dot: a line with no length and a round tip.
    if (points.length === 1) return `M${first.x} ${first.y}h0.01`;
    let path = `M${first.x} ${first.y}`;
    for (let i = 1; i < points.length - 1; i++) {
        const { x, y } = points[i];
        const next = points[i + 1];
        path += `Q${x} ${y} ${(x + next.x) / 2} ${(y + next.y) / 2}`;
    }
    const last = points[points.length - 1];
    return `${path}L${last.x} ${last.y}`;
};
