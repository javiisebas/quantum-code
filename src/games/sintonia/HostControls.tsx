'use client';

import { Button } from '@/platform/ui/Button';
import type { SintoniaEngine } from './use-sintonia-engine';
import { acc } from './look';

/**
 * The host's one button for each moment. It is the same whether this device is showing the board
 * or the host's own player view, which is why it is not part of either.
 */
export function HostControls({ engine }: { engine: SintoniaEngine }) {
    const { state } = engine;
    switch (state.phase) {
        case 'clue':
            return (
                <Button variant="secondary" size="md" onPress={engine.skip}>
                    Saltar a {state.psychic.name}
                </Button>
            );
        case 'guess':
        case 'bet':
            return (
                <Button
                    variant="secondary"
                    size="md"
                    isDisabled={!engine.canForce}
                    onPress={engine.force}
                >
                    No esperar más
                </Button>
            );
        case 'reveal':
            return (
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    className="min-w-56"
                    onPress={engine.next}
                >
                    {state.totalRounds !== null && state.round >= state.totalRounds
                        ? 'Ver el resultado final'
                        : 'Siguiente turno'}
                </Button>
            );
        case 'final':
            return (
                <Button
                    variant="accent"
                    accentClass={acc.solidButton}
                    className="min-w-56"
                    onPress={engine.restart}
                >
                    Jugar otra vez
                </Button>
            );
        default:
            return null;
    }
}
