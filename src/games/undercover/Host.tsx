'use client';

import { PerPlayerHost } from '../_shared/PerPlayerHost';
import { undercoverContent } from './content';
import { buildUndercover, projectUndercover } from './domain';
import { undercoverManifest } from './manifest';
import { UndercoverCard } from './UndercoverCard';

/**
 * Undercover host (shared screen): configure players, show the join code + QR — and, with
 * «Yo también juego», this device becomes the host's own secret card.
 */
export function UndercoverHost() {
    return (
        <PerPlayerHost
            game={undercoverManifest.id}
            content={undercoverContent}
            build={({ count, options }) => {
                const [pair] = options.draw(1);
                const impostors = options.settings.choice('impostors');
                return buildUndercover({
                    count,
                    pair,
                    impostors: impostors === 'auto' ? 'auto' : Number(impostors),
                    mrWhite: options.settings.flag('mrWhite'),
                });
            }}
            project={projectUndercover}
            card={(view, actions) => <UndercoverCard view={view} actions={actions} />}
        />
    );
}
