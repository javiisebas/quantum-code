'use client';

import { HostActions } from '../_shared/live/HostActions';
import { inPlay, nameOf, STALLED_MS } from './domain';
import { acc } from './look';
import type { BombaEngine } from './use-bomba-engine';
import { useElapsed } from './use-deadline';

/**
 * What the host can do at each moment. It is the same whether this device is showing the board or
 * the host's own player view, which is why it is not part of either.
 */
export function HostControls({ engine, me }: { engine: BombaEngine; me?: number }) {
    const { state } = engine;
    const stalled = useElapsed(state.heldSince, STALLED_MS);

    if (state.phase === 'final') {
        return (
            <HostActions
                primary={{
                    label: 'Jugar otra vez',
                    onPress: engine.restart,
                    accentClass: acc.solidButton,
                }}
                secondary={[{ label: 'Cambiar jugadores u opciones', onPress: engine.toLobby }]}
            />
        );
    }
    if (state.phase !== 'playing' || state.holder === me) return null;

    const name = nameOf(state, state.holder);
    return (
        // The room is there from the start, or the button would push the screen when it turns up.
        <div className="flex min-h-11 w-full shrink-0 justify-center">
            {stalled && (
                <HostActions
                    secondary={[
                        {
                            label:
                                inPlay(state).length > 2
                                    ? `${name} no está: que siga otro`
                                    : `${name} no está: terminar`,
                            onPress: engine.skip,
                        },
                    ]}
                />
            )}
        </div>
    );
}
