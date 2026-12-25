'use client';

import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { PhoneStage } from '../_shared/live/PhoneStage';
import { PISTA_UNICA_ID } from './manifest';

/** Pista única phone: joins like any live game, with its screens still to come. */
export function PistaUnicaPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={PISTA_UNICA_ID} code={code}>
            {({ name }) => (
                <PhoneStage>
                    <p className="text-lg text-gray-300">Muy pronto podréis jugar, {name}.</p>
                </PhoneStage>
            )}
        </LivePlayerShell>
    );
}
