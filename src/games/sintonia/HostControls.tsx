'use client';

import { HostActions } from '../_shared/live/HostActions';
import { useTimeUp } from '../_shared/live/use-time-up';
import { acc } from './look';
import type { SintoniaEngine } from './use-sintonia-engine';

/**
 * What the host can do at each moment. It is the same whether this device is showing the board or
 * the host's own player view, which is why it is not part of either.
 */
export function HostControls({ engine }: { engine: SintoniaEngine }) {
    const { state, canForce } = engine;
    const timeUp = useTimeUp(state.guessEndsAt);
    switch (state.phase) {
        case 'clue':
            return (
                <HostActions
                    secondary={[{ label: `Saltar a ${state.psychic.name}`, onPress: engine.skip }]}
                />
            );
        case 'guess':
        case 'bet':
            return (
                <HostActions
                    secondary={[
                        {
                            label: !canForce
                                ? 'Esperando la primera aguja'
                                : timeUp
                                  ? '¡Tiempo! Cerrar ya'
                                  : 'No esperar más',
                            onPress: engine.force,
                            isDisabled: !canForce,
                        },
                    ]}
                />
            );
        case 'reveal':
            return (
                <HostActions
                    primary={{
                        label:
                            state.totalRounds !== null && state.round >= state.totalRounds
                                ? 'Ver el resultado final'
                                : 'Siguiente turno',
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
