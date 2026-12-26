'use client';

import { HostActions } from '../_shared/live/HostActions';
import { lastResolved, playAt } from './domain';
import { acc } from './look';
import type { SinDecirloEngine } from './use-sin-decirlo-engine';

/**
 * What the host can do at each moment, the same on the board and under the host's own player view.
 * `seat` is the host's when they play: while they describe, their screen already has all of it.
 */
export function HostControls({ engine, seat }: { engine: SinDecirloEngine; seat?: number }) {
    const { state } = engine;
    const describing = state.describer.seat === seat;
    switch (state.phase) {
        case 'ready':
            return describing ? null : (
                <HostActions
                    secondary={[
                        { label: `Saltar a ${state.describer.name}`, onPress: engine.skip },
                    ]}
                />
            );
        case 'play': {
            if (describing) return null;
            const last = lastResolved(state.plays);
            return (
                <HostActions
                    secondary={[
                        ...(playAt(state.plays, last).buzzed
                            ? [{ label: 'Anular el ¡Alto!', onPress: () => engine.pardon(last) }]
                            : []),
                        { label: 'Terminar el turno', onPress: engine.closeTurn },
                    ]}
                />
            );
        }
        case 'review':
            return (
                <HostActions
                    primary={{
                        label: 'Está bien, seguimos',
                        onPress: engine.next,
                        accentClass: acc.solidButton,
                    }}
                />
            );
        case 'final':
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
        default:
            return null;
    }
}
