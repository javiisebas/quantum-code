'use client';

import { ClassnameHelper } from '@/platform/util/classnames';
import { KeyboardEvent, PointerEvent, useId, useRef } from 'react';
import type { Spectrum } from './content';
import { BANDS } from './domain';

/**
 * The Sintonía instrument: a half-moon dial with a hidden target, a lid that swings open over it
 * and as many needles as the moment calls for. One component for every screen — the psychic's
 * secret, the needle under your thumb, the shared board, the reveal — so a point on one device is
 * unmistakably the same point on another.
 *
 * Dial units run 0 (left) → 100 (right) over the 180° of the arc.
 */

const CX = 200;
const CY = 200;
const R = 190;
/** Where needles start: the hub hides anything closer to the centre. */
const HUB = 26;

const point = (value: number, radius: number): [number, number] => {
    const angle = Math.PI * (1 - value / 100);
    return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)];
};

/** A pie slice between two dial values. Never spans more than 180°, so the arc flag stays 0. */
const slice = (from: number, to: number): string => {
    const [x1, y1] = point(from, R);
    const [x2, y2] = point(to, R);
    return `M ${CX} ${CY} L ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2} Z`;
};

const HALF_DISC = slice(0, 100);

/** Widest first, so each band paints over the middle of the previous one. */
const WEDGES = [...BANDS].reverse();
const WEDGE_FILL: Record<number, string> = { 2: '#155e75', 3: '#0891b2', 4: '#a5f3fc' };
const WEDGE_INK: Record<number, string> = { 2: '#a5f3fc', 3: '#ecfeff', 4: '#083344' };

export interface Needle {
    id: string | number;
    value: number;
    color: string;
    /** One or two letters in the needle's head: whose guess it is. */
    label?: string;
    /** A reference needle (the team's, while you hold your own): dashed and headless. */
    ghost?: boolean;
}

interface DialProps {
    spectrum: Spectrum;
    /** Centre of the target. Null when this screen must not know it. */
    target?: number | null;
    /** The lid over the target; shut by default when there is none. true → false swings it open. */
    covered?: boolean;
    needles?: Needle[];
    /** Makes the dial draggable: called with a whole dial value. */
    onChange?: (value: number) => void;
    /** The value being dragged; required with `onChange`. */
    value?: number;
    className?: string;
}

/** Heads of needles that landed together step inwards instead of piling up. */
const headRadius = (needles: Needle[], needle: Needle): number => {
    const labelled = needles.filter((other) => other.label);
    const sorted = [...labelled].sort((a, b) => a.value - b.value);
    let level = 0;
    for (let i = 1; i < sorted.length; i++) {
        level = sorted[i].value - sorted[i - 1].value < 7 ? (level + 1) % 4 : 0;
        if (sorted[i].id === needle.id) return R - 22 - level * 30;
    }
    return R - 22;
};

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export function Dial({
    spectrum,
    target = null,
    covered = target === null,
    needles = [],
    onChange,
    value = 50,
    className,
}: DialProps) {
    const id = useId();
    const svgRef = useRef<SVGSVGElement>(null);
    const dragging = useRef(false);

    const moveTo = (event: PointerEvent<SVGSVGElement>) => {
        const matrix = svgRef.current?.getScreenCTM();
        if (!matrix || !onChange) return;
        const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
        const dx = at.x - CX;
        const dy = CY - at.y;
        // On the hub every direction is a twitch away from every other: ignore it.
        if (Math.hypot(dx, dy) < HUB) return;
        // A thumb that slides under the baseline is still pointing left or right.
        const angle = dy <= 0 ? (dx < 0 ? Math.PI : 0) : Math.atan2(dy, dx);
        onChange(clamp((1 - angle / Math.PI) * 100));
    };

    const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
        if (!onChange) return;
        const steps: Record<string, number> = {
            ArrowLeft: -1,
            ArrowDown: -1,
            ArrowRight: 1,
            ArrowUp: 1,
            PageDown: -10,
            PageUp: 10,
            Home: -100,
            End: 100,
        };
        const step = steps[event.key];
        if (step === undefined) return;
        event.preventDefault();
        onChange(clamp(value + step));
    };

    const interactive = onChange
        ? {
              role: 'slider',
              tabIndex: 0,
              'aria-label': `Aguja entre ${spectrum.left} y ${spectrum.right}`,
              'aria-valuemin': 0,
              'aria-valuemax': 100,
              'aria-valuenow': value,
              onKeyDown,
              onPointerDown: (event: PointerEvent<SVGSVGElement>) => {
                  dragging.current = true;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  moveTo(event);
              },
              onPointerMove: (event: PointerEvent<SVGSVGElement>) => {
                  if (dragging.current) moveTo(event);
              },
              onPointerUp: () => {
                  dragging.current = false;
              },
              onPointerCancel: () => {
                  dragging.current = false;
              },
          }
        : { role: 'img', 'aria-label': `Dial entre ${spectrum.left} y ${spectrum.right}` };

    return (
        <div
            // Capped by height through its width: the arc and the poles stay the same size.
            className={ClassnameHelper.join(
                'flex w-full max-w-[82dvh] flex-col items-center gap-2',
                className,
            )}
        >
            <svg
                ref={svgRef}
                viewBox="0 0 400 214"
                className={ClassnameHelper.join(
                    'w-full select-none',
                    onChange &&
                        'cursor-grab touch-none rounded-3xl outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/50 active:cursor-grabbing',
                )}
                {...interactive}
            >
                <defs>
                    <clipPath id={`${id}-face`}>
                        <path d={HALF_DISC} />
                    </clipPath>
                    <linearGradient id={`${id}-lid`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#334155" />
                        <stop offset="1" stopColor="#1e293b" />
                    </linearGradient>
                </defs>

                <path d={HALF_DISC} fill="#e2e8f0" fillOpacity={0.09} />

                <g clipPath={`url(#${id}-face)`}>
                    {target !== null && (
                        <>
                            {WEDGES.map(({ points, half }) => (
                                <path
                                    key={points}
                                    d={slice(
                                        Math.max(0, target - half),
                                        Math.min(100, target + half),
                                    )}
                                    fill={WEDGE_FILL[points]}
                                />
                            ))}
                            {[-12, -6, 0, 6, 12].map((offset) => {
                                const at = target + offset;
                                // A wedge cut by the edge has no room for its number.
                                if (at < 2 || at > 98) return null;
                                const points = offset === 0 ? 4 : Math.abs(offset) === 6 ? 3 : 2;
                                const [x, y] = point(at, R - 16);
                                return (
                                    <text
                                        key={offset}
                                        x={x}
                                        y={y}
                                        fill={WEDGE_INK[points]}
                                        fontSize={17}
                                        fontWeight={800}
                                        textAnchor="middle"
                                        dominantBaseline="central"
                                        transform={`rotate(${at * 1.8 - 90} ${x} ${y})`}
                                    >
                                        {points}
                                    </text>
                                );
                            })}
                        </>
                    )}
                    {/* The lid. It lies over the whole face and swings a half turn to open. */}
                    <g
                        style={{
                            transform: `rotate(${covered ? 0 : 180}deg)`,
                            transformOrigin: `${CX}px ${CY}px`,
                            transition: 'transform 1100ms cubic-bezier(0.7, 0, 0.2, 1)',
                        }}
                    >
                        <path d={HALF_DISC} fill={`url(#${id}-lid)`} />
                        {[60, 100, 140, 180].map((radius) => (
                            <circle
                                key={radius}
                                cx={CX}
                                cy={CY}
                                r={radius}
                                fill="none"
                                stroke="#67e8f9"
                                strokeOpacity={0.14}
                                strokeWidth={2}
                            />
                        ))}
                    </g>
                </g>

                {/* Ticks on the rim: something to judge "a bit more to the left" against. */}
                {Array.from({ length: 21 }, (_, i) => i * 5).map((at) => {
                    const [x1, y1] = point(at, R);
                    const [x2, y2] = point(at, R + (at % 25 === 0 ? 8 : 4));
                    return (
                        <line
                            key={at}
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#fff"
                            strokeOpacity={at % 25 === 0 ? 0.5 : 0.22}
                            strokeWidth={2}
                            strokeLinecap="round"
                        />
                    );
                })}

                {needles.map((needle) => {
                    const head = needle.label ? headRadius(needles, needle) : R - 6;
                    return (
                        // Drawn pointing left (0) and rotated, so a new value is a CSS turn.
                        <g
                            key={needle.id}
                            style={{
                                transform: `rotate(${needle.value * 1.8}deg)`,
                                transformOrigin: `${CX}px ${CY}px`,
                                transition:
                                    onChange && !needle.ghost
                                        ? undefined
                                        : 'transform 500ms cubic-bezier(0.3, 1.2, 0.5, 1)',
                            }}
                        >
                            <line
                                x1={CX}
                                y1={CY}
                                x2={CX - head}
                                y2={CY}
                                stroke={needle.color}
                                strokeWidth={needle.ghost ? 3 : needle.label ? 3 : 6}
                                strokeDasharray={needle.ghost ? '4 7' : undefined}
                                strokeOpacity={needle.ghost ? 0.8 : 1}
                                strokeLinecap="round"
                            />
                            {needle.label && (
                                <>
                                    <circle
                                        cx={CX - head}
                                        cy={CY}
                                        r={14}
                                        fill="#0b1220"
                                        stroke={needle.color}
                                        strokeWidth={3}
                                    />
                                    <text
                                        x={CX - head}
                                        y={CY}
                                        fill="#fff"
                                        fontSize={13}
                                        fontWeight={800}
                                        textAnchor="middle"
                                        dominantBaseline="central"
                                        transform={`rotate(${-needle.value * 1.8} ${CX - head} ${CY})`}
                                    >
                                        {needle.label}
                                    </text>
                                </>
                            )}
                        </g>
                    );
                })}

                <circle cx={CX} cy={CY} r={12} fill="#f8fafc" />
            </svg>
            <Poles spectrum={spectrum} />
        </div>
    );
}

/** The two ends of the card, sitting under the ends of the arc they name. */
export function Poles({ spectrum }: { spectrum: Spectrum }) {
    return (
        <div className="grid w-full grid-cols-2 gap-3 text-sm font-bold leading-tight sm:text-lg tv:text-2xl">
            <p className="text-balance text-left text-cyan-200">
                <span aria-hidden="true">◀ </span>
                {spectrum.left}
            </p>
            <p className="text-balance text-right text-cyan-200">
                {spectrum.right}
                <span aria-hidden="true"> ▶</span>
            </p>
        </div>
    );
}
