'use client';

import { HostActions } from '../_shared/live/HostActions';
import { acc } from './look';
import { isDouble, useReveal } from './parts';
import type { ChispasEngine } from './use-chispas-engine';

/**
 * What the host can do at each moment. It is the same whether this device is showing the board or
 * the host's own player view, which is why it is not part of either.
 */
export function HostControls({ engine }: { engine: ChispasEngine }) {
    const { state, canClose } = engine;
    const { done } = useReveal(state);
    switch (state.phase) {
        case 'write':
            return (
                <HostActions
                    secondary={[
                        // Not once somebody has sent theirs: it would throw their joke away.
                        ...(state.ready.length === 0
                            ? [{ label: 'Otro reto', onPress: engine.swap }]
                            : []),
                        ...(canClose ? [{ label: 'No esperar más', onPress: engine.close }] : []),
                    ]}
                />
            );
        case 'vote':
            return (
                <HostActions
                    secondary={[
                        {
                            // With no clock and nobody voting, this is the only way on.
                            label: canClose ? 'No esperar más' : 'Saltar la votación',
                            onPress: engine.close,
                        },
                    ]}
                />
            );
        case 'reveal':
            return done ? (
                <HostActions
                    primary={{
                        label: isDouble(state) ? 'Ver quién gana' : 'Siguiente ronda',
                        onPress: engine.next,
                        accentClass: acc.solidButton,
                    }}
                />
            ) : (
                <HostActions secondary={[{ label: 'Saltar', onPress: engine.showAll }]} />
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
    }
}
