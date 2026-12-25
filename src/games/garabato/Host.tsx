'use client';

import { accentOf } from '../_shared/accents';
import { LiveBoard } from '../_shared/live/LiveBoard';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { GARABATO_ID, garabatoManifest } from './manifest';

const acc = accentOf(garabatoManifest.accent);

/** Garabato host: the shared live lobby, with the board still to come. */
export function GarabatoHost() {
    return (
        <LiveLobby game={GARABATO_ID} content={undefined} hostCanPlay>
            {() => (
                <LiveBoard
                    manifest={garabatoManifest}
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
