'use client';

import { HostActions } from '../_shared/live/HostActions';
import { acc } from './look';
import type { GarabatoEngine } from './use-garabato-engine';

const NEXT_LABEL = {
    sketch: 'Siguiente dibujo',
    round: 'Siguiente ronda',
    final: 'Ver el resultado final',
} as const;

/** What the host can do at each moment, the same on the board and on the host's own phone. */
export function HostControls({ engine }: { engine: GarabatoEngine }) {
    const { state, following, hurried } = engine;
    switch (state.phase) {
        case 'draw':
        case 'title':
        case 'vote':
            // It never cuts anybody off: phones send what they have when the time is up.
            return (
                <HostActions
                    secondary={[
                        {
                            label: hurried ? '¡Últimos segundos!' : 'Meter prisa',
                            onPress: engine.hurry,
                            isDisabled: hurried,
                        },
                    ]}
                />
            );
        case 'reveal':
        case 'blank':
            return (
                <HostActions
                    primary={{
                        label: NEXT_LABEL[following],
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
    }
}
