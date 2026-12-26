'use client';

import { ConfirmModal } from '@/platform/ui/ConfirmModal';
import { useModal } from '@/platform/ui/modal-context';
import { HostActions } from '../_shared/live/HostActions';
import { nameOf, acc } from './look';
import type { SpyfallEngine } from './use-spyfall-engine';

/**
 * What the host can do at each moment. It is the same whether this device is showing the board or
 * the host's own player view, which is why it is not part of either.
 */
export function HostControls({ engine }: { engine: SpyfallEngine }) {
    const { openModal } = useModal();
    const { state } = engine;
    switch (state.phase) {
        case 'cards':
            return (
                <HostActions
                    secondary={[
                        { label: 'Empezar ya', onPress: engine.begin },
                        { label: 'Repartir otra vez', onPress: engine.redeal },
                    ]}
                />
            );
        case 'talk':
            return (
                <HostActions
                    secondary={[
                        { label: 'Votar ya', onPress: engine.callVote },
                        {
                            label: 'Repartir otra vez',
                            onPress: () =>
                                openModal(
                                    <ConfirmModal
                                        title="¿Repartir otra vez?"
                                        message="Esta ronda no cuenta: cambian el lugar y el espía. Para cuando a alguien se le escapa lo que no debía."
                                        confirmLabel="Repartir"
                                        cancelLabel="Seguir jugando"
                                        onConfirm={engine.redeal}
                                    />,
                                ),
                        },
                    ]}
                />
            );
        case 'accuse':
        case 'vote':
            return <HostActions secondary={[{ label: 'No esperar más', onPress: engine.force }]} />;
        case 'guess':
            return (
                <HostActions
                    secondary={[
                        {
                            label:
                                state.guesser === null
                                    ? 'No contesta'
                                    : `${nameOf(state, state.guesser)} no contesta`,
                            onPress: engine.force,
                        },
                    ]}
                />
            );
        case 'reveal':
            return (
                <HostActions
                    primary={{
                        label: engine.lastHand ? 'Ver el resultado final' : 'Siguiente ronda',
                        onPress: engine.next,
                        accentClass: acc.solidButton,
                    }}
                    secondary={
                        engine.lastHand ? [] : [{ label: 'Terminar aquí', onPress: engine.end }]
                    }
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
