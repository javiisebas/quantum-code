/**
 * The next value one press away, on the grid that starts at `min`. A value off that grid (the
 * clamped `max`, or a setting saved before the step changed) lands on the nearest mark in the
 * direction of travel instead of dragging its offset along.
 */
export function stepValue(
    value: number,
    direction: 1 | -1,
    { min, max, step }: { min: number; max: number; step: number },
): number {
    const marks = (value - min) / step;
    const mark = direction === 1 ? Math.floor(marks + 1e-9) + 1 : Math.ceil(marks - 1e-9) - 1;
    const next = Number((min + mark * step).toFixed(6));
    return Math.min(max, Math.max(min, next));
}
