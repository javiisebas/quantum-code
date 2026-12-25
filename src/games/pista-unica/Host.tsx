'use client';

import { accentOf } from '../_shared/accents';
import { LiveBoard } from '../_shared/live/LiveBoard';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { PISTA_UNICA_ID, pistaUnicaManifest } from './manifest';

const acc = accentOf(pistaUnicaManifest.accent);

/** Pista única host: the shared live lobby, with the board still to come. */
export function PistaUnicaHost() {
    return (
        <LiveLobby game={PISTA_UNICA_ID} content={undefined} hostCanPlay>
            {() => (
                <LiveBoard
                    manifest={pistaUnicaManifest}
                    accentChip={acc.chip}
                    round={null}
                    totalRounds={null}
                >
                    <p className="text-center text-lg text-gray-300">Muy pronto podréis jugar.</p>
                </LiveBoard>
            )}
        </LiveLobby>
    );
}
