'use client';

import { accentOf } from '../_shared/accents';
import { LiveBoard } from '../_shared/live/LiveBoard';
import { LiveLobby } from '../_shared/live/LiveLobby';
import { SIN_DECIRLO_ID, sinDecirloManifest } from './manifest';

const acc = accentOf(sinDecirloManifest.accent);

/** Sin decirlo host: the shared live lobby, with the board still to come. */
export function SinDecirloHost() {
    return (
        <LiveLobby game={SIN_DECIRLO_ID} content={undefined} hostCanPlay>
            {() => (
                <LiveBoard
                    manifest={sinDecirloManifest}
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
