'use client';

import { RoundFullCard } from '@/games/_shared/RoundFullCard';
import { SecretCardScreen } from '@/games/_shared/SecretCardScreen';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Surface } from '@/platform/ui/Surface';
import { FC, ReactNode } from 'react';
import type { UndercoverSeatView } from './domain';
import { undercoverManifest } from './manifest';

interface UndercoverCardProps {
    view: UndercoverSeatView;
    /** Extra top-bar actions — the host playing from their own phone keeps its controls here. */
    actions?: ReactNode;
}

/**
 * This phone's secret Undercover card: only the word. Everyone with a word sees the exact same
 * layout — the card NEVER reveals whether this player is the impostor. Only Mr. White, who has no
 * word, learns what he is.
 */
export const UndercoverCard: FC<UndercoverCardProps> = ({ view, actions }) => {
    // More phones joined than seats dealt — this player has no assignment this round.
    if (view.kind === 'full') {
        return <RoundFullCard />;
    }

    const card =
        view.kind === 'mr-white'
            ? {
                  label: 'Eres Mr. White',
                  title: 'No tienes palabra',
                  text: 'Escucha a los demás y di algo que cuele. Si te pillan, aún puedes ganar: adivina la palabra de los civiles.',
              }
            : {
                  label: 'Tu palabra',
                  title: view.word,
                  text: 'Descríbela en alto con una sola palabra cuando llegue tu turno.',
              };

    return (
        <SecretCardScreen manifest={undercoverManifest} seat={view.seat} actions={actions}>
            <Surface className="flex w-full flex-col items-center p-6 text-center sm:p-8">
                <Eyebrow>{card.label}</Eyebrow>
                <h1 className="mt-1 max-w-full break-words text-3xl font-extrabold text-emerald-300">
                    {card.title}
                </h1>
                <p className="mt-4 text-sm text-gray-300">{card.text}</p>
            </Surface>
        </SecretCardScreen>
    );
};
