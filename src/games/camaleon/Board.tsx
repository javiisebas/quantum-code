import { FOCUS_RING } from '@/platform/ui/Button';
import { ClassnameHelper } from '@/platform/util/classnames';
import { acc } from './look';
import type { Topic } from './topic';

export type CellMark = 'hit' | 'miss' | 'pointing';

const MARK: Record<CellMark, { look: string; icon?: string; spoken: string }> = {
    hit: { look: `${acc.solidButton} ring-lime-300`, icon: '🎯', spoken: 'la palabra secreta' },
    miss: {
        look: 'bg-rose-500/20 text-rose-200 ring-rose-400/60 line-through',
        spoken: 'fallo',
    },
    pointing: {
        look: 'bg-white/20 text-white ring-2 ring-white',
        icon: '👆',
        spoken: 'señalada',
    },
};

/** `phone` keeps the board to a third of a small screen; `room` is read from the sofa. */
const SIZE = {
    phone: {
        grid: 'gap-1.5',
        cell: 'min-h-12 text-[0.68rem] tracking-tight sm:text-xs short:min-h-9',
    },
    room: {
        grid: 'gap-1.5 sm:gap-2 tv:gap-3',
        cell: 'min-h-12 text-[0.68rem] tracking-tight sm:min-h-16 sm:text-base sm:tracking-normal short:min-h-9 sm:short:min-h-12 tv:min-h-24 tv:text-2xl',
    },
} as const;

/**
 * The theme's sixteen words. They look the same on every screen, so nobody's phone gives them
 * away; only the end of the round marks any. With `onPick` the cells become buttons.
 */
export function Board({
    topic,
    size,
    marks = {},
    onPick,
}: {
    topic: Topic;
    size: keyof typeof SIZE;
    marks?: Partial<Record<number, CellMark>>;
    onPick?: (cell: number) => void;
}) {
    return (
        <ul
            aria-label={`Tablero: ${topic.theme}`}
            className={ClassnameHelper.join('grid w-full shrink-0 grid-cols-4', SIZE[size].grid)}
        >
            {topic.words.map((word, cell) => {
                const mark = marks[cell];
                const className = ClassnameHelper.join(
                    'relative flex h-full w-full items-center justify-center hyphens-auto break-words rounded-lg px-0.5 py-1 text-center font-semibold leading-tight ring-1 ring-inset transition-colors',
                    SIZE[size].cell,
                    mark ? MARK[mark].look : 'bg-white/5 text-gray-200 ring-white/10',
                );
                const content = (
                    <>
                        <span className="min-w-0 max-w-full">{word}</span>
                        {mark && <span className="sr-only">, {MARK[mark].spoken}</span>}
                        {mark && MARK[mark].icon && (
                            <span aria-hidden="true" className="absolute -bottom-2 right-0 text-lg">
                                {MARK[mark].icon}
                            </span>
                        )}
                    </>
                );
                return (
                    <li key={word} className="min-w-0">
                        {onPick ? (
                            <button
                                type="button"
                                aria-pressed={mark === 'pointing'}
                                onClick={() => onPick(cell)}
                                className={ClassnameHelper.join(className, FOCUS_RING)}
                            >
                                {content}
                            </button>
                        ) : (
                            <div className={className}>{content}</div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
