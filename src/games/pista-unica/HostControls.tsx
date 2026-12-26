'use client';

import { HostActions } from '../_shared/live/HostActions';
import { acc, nameOf } from './look';
import type { PistaEngine } from './use-pista-engine';

/**
 * What the host can do at each moment, the same on the board and on the host's own phone view.
 * It never says anything about the word: the host may be the one guessing.
 */
export function HostControls({ engine, me }: { engine: PistaEngine; me?: number }) {
    const { state, canForce, force, next, redeal } = engine;
    const guesser = nameOf(state.players, state.guesser);
    const skip = {
        label: state.guesser === me ? 'Que adivine otro' : `Saltar a ${guesser}`,
        onPress: () => redeal('skip'),
    };
    switch (state.phase) {
        case 'choose':
            return <HostActions secondary={[{ label: 'Elegir al azar', onPress: force }, skip]} />;
        case 'clues':
            return (
                <HostActions
                    secondary={[
                        {
                            label: canForce ? 'No esperar más' : 'Esperando la primera',
                            onPress: force,
                            isDisabled: !canForce,
                        },
                        { label: 'Otra palabra', onPress: () => redeal('swap') },
                        skip,
                    ]}
                />
            );
        case 'compare':
            return <HostActions secondary={[{ label: 'No esperar más', onPress: force }]} />;
        case 'guess':
            // The guesser has a button of their own for this.
            return state.guesser === me ? null : (
                <HostActions secondary={[{ label: `Pasar por ${guesser}`, onPress: force }]} />
            );
        case 'result':
            return (
                <HostActions
                    primary={{
                        label:
                            state.cardNumber >= state.cards
                                ? 'Ver el resultado'
                                : 'Siguiente carta',
                        onPress: next,
                        accentClass: acc.solidButton,
                    }}
                />
            );
        case 'final':
            return (
                <HostActions
                    primary={{
                        label: 'Jugar otra vez',
                        onPress: () => redeal('restart'),
                        accentClass: acc.solidButton,
                    }}
                    secondary={[{ label: 'Cambiar jugadores u opciones', onPress: engine.toLobby }]}
                />
            );
    }
}
