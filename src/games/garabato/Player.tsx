'use client';

import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { PhoneStage } from '../_shared/live/PhoneStage';
import { GARABATO_ID } from './manifest';

/** Garabato phone: joins like any live game, with its screens still to come. */
export function GarabatoPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={GARABATO_ID} code={code}>
            {({ name }) => (
                <PhoneStage>
                    <p className="text-lg text-gray-300">Muy pronto podréis jugar, {name}.</p>
                </PhoneStage>
            )}
        </LivePlayerShell>
    );
}
