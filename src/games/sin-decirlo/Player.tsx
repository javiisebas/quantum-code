'use client';

import { LivePlayerShell } from '../_shared/live/LivePlayerShell';
import { PhoneStage } from '../_shared/live/PhoneStage';
import { SIN_DECIRLO_ID } from './manifest';

/** Sin decirlo phone: joins like any live game, with its screens still to come. */
export function SinDecirloPlayer({ code }: { code: number | null }) {
    return (
        <LivePlayerShell game={SIN_DECIRLO_ID} code={code}>
            {({ name }) => (
                <PhoneStage>
                    <p className="text-lg text-gray-300">Muy pronto podréis jugar, {name}.</p>
                </PhoneStage>
            )}
        </LivePlayerShell>
    );
}
