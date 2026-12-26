'use client';

import { Button } from '@/platform/ui/Button';
import { useModal } from '@/platform/ui/modal-context';
import { PickPlayer } from '@/platform/ui/PickPlayer';
import { ModalBody, ModalFooter, ModalHeader } from '@heroui/react';
import { useState } from 'react';
import type { LivePlayer } from '../_shared/live/live-session';
import { HostActions } from '../_shared/live/HostActions';
import type { Phase } from './domain';
import { acc } from './look';
import type { WerewolfEngine } from './use-werewolf-engine';

const NEXT_LABEL: Partial<Record<Phase, string>> = {
    debate: 'A debatir',
    night: 'Que caiga la noche',
    hunter: 'Un último disparo…',
    final: 'Ver cómo acaba',
};

/** The way past whoever is not answering. Every one of these also happens by itself. */
const HURRY_LABEL: Partial<Record<Phase, string>> = {
    cards: 'Empezar ya',
    night: 'No esperar más',
    dawn: 'No esperar más',
    debate: 'Pasar a votar',
    vote: 'Cerrar la votación',
    hunter: 'Que no dispare',
};

/**
 * What the host can do at each moment, the same under the board and under the host's own phone
 * view. It never says who is missing at night: the host plays too.
 */
export function HostControls({ engine }: { engine: WerewolfEngine }) {
    const { state, next, advance } = engine;
    const { openModal } = useModal();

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

    const takeOut = {
        label: 'Alguien se ha ido',
        onPress: () =>
            openModal(
                <LeaveModal
                    players={state.players.filter(({ seat }) => state.alive.includes(seat))}
                    onLeave={engine.leave}
                />,
            ),
    };
    const hurry = HURRY_LABEL[state.phase];
    return hurry ? (
        <HostActions secondary={[{ label: hurry, onPress: advance }, takeOut]} />
    ) : (
        <HostActions
            primary={{
                label: NEXT_LABEL[next] ?? 'Seguir',
                onPress: advance,
                accentClass: acc.solidButton,
            }}
            secondary={[takeOut]}
        />
    );
}

function LeaveModal({
    players,
    onLeave,
}: {
    players: LivePlayer[];
    onLeave: (seat: number) => void;
}) {
    const { closeModal } = useModal();
    const [seat, setSeat] = useState<number | null>(null);
    return (
        <>
            <ModalHeader className="text-lg font-bold text-white">¿Quién se ha ido?</ModalHeader>
            <ModalBody>
                <p className="text-sm text-gray-300">
                    Sale de esta partida y nadie más cae por ello. No se puede deshacer.
                </p>
                <PickPlayer
                    players={players}
                    value={seat}
                    onChange={setSeat}
                    accentClass={acc.solidButton}
                />
            </ModalBody>
            <ModalFooter className="gap-2">
                <Button variant="secondary" onPress={closeModal}>
                    Cancelar
                </Button>
                <Button
                    variant="primary"
                    isDisabled={seat === null}
                    onPress={() => {
                        if (seat !== null) onLeave(seat);
                        closeModal();
                    }}
                >
                    Sacar de la partida
                </Button>
            </ModalFooter>
        </>
    );
}
