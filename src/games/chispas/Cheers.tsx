'use client';

import { feedback } from '@/platform/feedback';
import { FOCUS_RING } from '@/platform/ui/Button';
import { ClassnameHelper } from '@/platform/util/classnames';
import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { CheerInput, CHEERS } from './domain';

/** One phone's burst, and everything on screen at once: enough to feel, cheap to draw. */
const MAX_BURST = 3;
const MAX_FLOATING = 24;
const TAP_GAP_MS = 250;

interface Floating {
    id: number;
    emoji: string;
    left: number;
    drift: number;
    rise: number;
}

/**
 * Emojis rising over the screen, by seat. Phones send how many they have sent so far and not each
 * one, so a lost or merged message costs nothing.
 */
export function FloatingCheers({ cheers }: { cheers: Record<number, CheerInput> }) {
    const [floating, setFloating] = useState<Floating[]>([]);
    const seen = useRef<Record<string, { nonce: string; count: number }>>({});
    const nextId = useRef(0);
    const key = JSON.stringify(cheers);

    useEffect(() => {
        const latest: Record<string, CheerInput> = JSON.parse(key);
        const fresh: Floating[] = [];
        for (const [seat, { nonce, emoji, count }] of Object.entries(latest)) {
            const last = seen.current[seat];
            const known = last?.nonce === nonce ? last.count : 0;
            seen.current[seat] = { nonce, count };
            // A lower count is a phone that reloaded and started counting again.
            const news = count >= known ? count - known : count;
            for (let i = 0; i < Math.min(news, MAX_BURST); i++) {
                fresh.push({
                    id: nextId.current++,
                    emoji: CHEERS[emoji],
                    left: 6 + Math.random() * 84,
                    drift: Math.random() * 80 - 40,
                    rise: window.innerHeight * (0.5 + Math.random() * 0.3),
                });
            }
        }
        if (fresh.length > 0) {
            setFloating((current) => [...current, ...fresh].slice(-MAX_FLOATING));
        }
    }, [key]);

    return (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
            {floating.map(({ id, emoji, left, drift, rise }) => (
                <motion.span
                    key={id}
                    className="absolute bottom-0 text-4xl tv:text-7xl"
                    style={{ left: `${left}%` }}
                    initial={{ y: 40, x: 0, opacity: 0 }}
                    animate={{ y: -rise, x: drift, opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 2.6, ease: 'easeOut' }}
                    onAnimationComplete={() =>
                        setFloating((current) => current.filter((item) => item.id !== id))
                    }
                >
                    {emoji}
                </motion.span>
            ))}
        </div>
    );
}

/** The phone's row of reactions, and its own echo of them. */
export function CheerBar({
    nonce,
    seat,
    others,
    onSend,
}: {
    nonce: string;
    seat: number;
    /** On the device that runs the game: what the rest of the table is sending. */
    others?: Record<number, CheerInput>;
    onSend: (value: CheerInput) => void;
}) {
    const [mine, setMine] = useState<CheerInput | null>(null);
    const lastTap = useRef(0);

    const cheer = (emoji: number) => {
        const now = Date.now();
        if (now - lastTap.current < TAP_GAP_MS) return;
        lastTap.current = now;
        const next = { nonce, emoji, count: (mine?.count ?? 0) + 1 };
        setMine(next);
        feedback('tap');
        onSend(next);
    };

    const shown = { ...others };
    delete shown[seat];
    if (mine) shown[seat] = mine;

    return (
        <>
            <FloatingCheers cheers={shown} />
            <div role="group" aria-label="Reacciona" className="flex shrink-0 justify-center gap-2">
                {CHEERS.map((emoji, index) => (
                    <button
                        key={emoji}
                        type="button"
                        aria-label={`Reaccionar con ${emoji}`}
                        onClick={() => cheer(index)}
                        className={ClassnameHelper.join(
                            'flex size-14 items-center justify-center rounded-2xl bg-white/5 text-2xl ring-1 ring-inset ring-white/15 transition hover:bg-white/10 active:scale-90 short:size-12',
                            FOCUS_RING,
                        )}
                    >
                        {emoji}
                    </button>
                ))}
            </div>
        </>
    );
}
