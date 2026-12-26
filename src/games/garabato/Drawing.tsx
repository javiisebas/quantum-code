'use client';

import { ClassnameHelper } from '@/platform/util/classnames';
import { useReducedMotion } from 'framer-motion';
import { memo, PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
    clampToSheet,
    decodeSketch,
    INKS,
    PAPER,
    pathOf,
    PEN_WIDTHS,
    Point,
    SHEET,
    Stroke,
    tidyStroke,
} from './sketch';

const VIEW_BOX = `0 0 ${SHEET} ${SHEET}`;
/** Closer than this to the last point, a finger has not really moved. */
const MIN_MOVE = 2;

/** `visible`: how many points of the stroke have been drawn so far. */
const StrokePath = memo(function StrokePath({
    stroke,
    visible = stroke.points.length,
}: {
    stroke: Stroke;
    visible?: number;
}) {
    return (
        <path
            d={pathOf(stroke.points.slice(0, visible))}
            stroke={INKS[stroke.color].hex}
            strokeWidth={PEN_WIDTHS[stroke.size]}
        />
    );
});

function Paper() {
    return <rect width={SHEET} height={SHEET} rx={20} fill={PAPER} />;
}

/** Points drawn so far: it counts up to `total` when `animate`, slower for a busier drawing. */
function useDrawnPoints(total: number, animate: boolean): number {
    const [drawn, setDrawn] = useState(animate ? 0 : total);
    useEffect(() => {
        if (!animate) {
            setDrawn(total);
            return;
        }
        const length = Math.min(4_500, Math.max(900, total * 14));
        const start = performance.now();
        let frame: number = requestAnimationFrame(function draw(now) {
            const progress = Math.min(1, Math.max(0, (now - start) / length));
            setDrawn(Math.round(total * progress));
            if (progress < 1) frame = requestAnimationFrame(draw);
        });
        return () => cancelAnimationFrame(frame);
    }, [total, animate]);
    return drawn;
}

/** A finished drawing. With `animate` it draws itself, in the order it was drawn. */
export function SketchView({
    strokes: encoded,
    label,
    animate = false,
    className,
}: {
    strokes: string;
    label: string;
    animate?: boolean;
    className?: string;
}) {
    const reducedMotion = useReducedMotion();
    const strokes = useMemo(() => decodeSketch(encoded) ?? [], [encoded]);
    const total = strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
    let left = useDrawnPoints(total, animate && !reducedMotion);
    return (
        <svg
            viewBox={VIEW_BOX}
            role="img"
            aria-label={label}
            className={ClassnameHelper.join('aspect-square w-full shrink-0', className)}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <Paper />
            {strokes.map((stroke, index) => {
                const visible = Math.min(stroke.points.length, left);
                left -= visible;
                return visible > 0 && <StrokePath key={index} stroke={stroke} visible={visible} />;
            })}
        </svg>
    );
}

/**
 * The sheet to draw on. It fills the box it is given and keeps the paper square inside. The stroke
 * under the finger is painted straight on the DOM, because React has nothing to add until it ends.
 */
export function SketchPad({
    strokes,
    color,
    size,
    onStroke,
}: {
    strokes: readonly Stroke[];
    color: number;
    size: number;
    onStroke: (stroke: Stroke) => void;
}) {
    const sheet = useRef<SVGSVGElement>(null);
    const livePath = useRef<SVGPathElement>(null);
    const live = useRef<{ pointer: number; points: Point[]; color: number; size: number } | null>(
        null,
    );

    const addPoint = (clientX: number, clientY: number) => {
        const matrix = sheet.current?.getScreenCTM();
        if (!matrix || !live.current) return;
        const spot = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
        const point = { x: clampToSheet(spot.x), y: clampToSheet(spot.y) };
        const { points } = live.current;
        const last = points.at(-1);
        if (last && Math.hypot(point.x - last.x, point.y - last.y) < MIN_MOVE) return;
        points.push(point);
    };
    const paint = () => livePath.current?.setAttribute('d', pathOf(live.current?.points ?? []));
    const finish = () => {
        const stroke = live.current;
        live.current = null;
        paint();
        if (stroke && stroke.points.length > 0) {
            const { points } = stroke;
            onStroke(tidyStroke({ color: stroke.color, size: stroke.size, points }));
        }
    };

    // The time can run out, and take the sheet away, with the finger down: that stroke counts too.
    const finishRef = useRef(finish);
    useEffect(() => {
        finishRef.current = finish;
    });
    useEffect(() => () => finishRef.current(), []);

    const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
        // One finger at a time: a resting palm must not draw, nor cut the stroke that is on.
        if (live.current || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        live.current = { pointer: event.pointerId, points: [], color, size };
        addPoint(event.clientX, event.clientY);
        paint();
    };
    const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
        if (live.current?.pointer !== event.pointerId) return;
        // The browser hands over one event per frame; the ones in between make the line smooth.
        const between = event.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const { clientX, clientY } of between.length > 0 ? between : [event]) {
            addPoint(clientX, clientY);
        }
        paint();
    };
    const onPointerEnd = (event: PointerEvent<SVGSVGElement>) => {
        if (live.current?.pointer === event.pointerId) finish();
    };

    return (
        <div className="relative min-h-0 w-full flex-1">
            <svg
                ref={sheet}
                viewBox={VIEW_BOX}
                role="img"
                aria-label="Tu dibujo"
                className="absolute inset-0 size-full cursor-crosshair touch-none select-none [-webkit-touch-callout:none]"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                onLostPointerCapture={onPointerEnd}
                onContextMenu={(event) => event.preventDefault()}
            >
                <Paper />
                {strokes.map((stroke, index) => (
                    <StrokePath key={index} stroke={stroke} />
                ))}
                <path ref={livePath} stroke={INKS[color].hex} strokeWidth={PEN_WIDTHS[size]} />
            </svg>
        </div>
    );
}
