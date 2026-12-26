'use client';

import { HostActions } from '../_shared/live/HostActions';
import { acc } from './look';
import { nameOf, useSuspense } from './parts';
import type { ImpostorEngine } from './use-impostor-engine';

/**
 * What the host can do at each moment, whether this device is showing the board or the host's own
 * player view. While the phones can move the game on by themselves, it is only a way out.
 */
export function HostControls({ engine }: { engine: ImpostorEngine }) {
    const { state, force, next, again, overrule, toLobby } = engine;
    // The buttons would give the role away before the board does.
    const revealed = useSuspense(state.nonce);
    switch (state.phase) {
        case 'deal':
            return <HostActions secondary={[{ label: 'Empezar ya', onPress: force }]} />;
        case 'describe':
            return (
                <HostActions
                    secondary={[
                        {
                            label: `Pasar el turno de ${nameOf(state, state.order[state.turn])}`,
                            onPress: force,
                        },
                    ]}
                />
            );
        case 'vote':
            return (
                <HostActions
                    secondary={[
                        {
                            label:
                                state.ready.length === 0
                                    ? 'Esperando el primer voto'
                                    : 'No esperar más',
                            onPress: force,
                            isDisabled: state.ready.length === 0,
                        },
                    ]}
                />
            );
        case 'guess':
            return revealed ? (
                <HostActions secondary={[{ label: 'Se rinde', onPress: force }]} />
            ) : null;
        case 'reveal':
        case 'verdict': {
            const ready = revealed || state.phase === 'verdict';
            return (
                <HostActions
                    primary={{
                        label: !ready
                            ? 'Redoble de tambor…'
                            : state.over
                              ? 'Ver quién era quién'
                              : 'Otra ronda',
                        onPress: next,
                        isDisabled: !ready,
                        accentClass: acc.solidButton,
                    }}
                    secondary={
                        state.phase === 'verdict' && state.guess?.text
                            ? [
                                  {
                                      label: state.guess.hit ? 'No vale' : 'Se la damos por buena',
                                      onPress: overrule,
                                  },
                              ]
                            : []
                    }
                />
            );
        }
        case 'end':
            return (
                <HostActions
                    primary={{
                        label: 'Otra palabra',
                        onPress: again,
                        accentClass: acc.solidButton,
                    }}
                    secondary={[{ label: 'Cambiar jugadores u opciones', onPress: toLobby }]}
                />
            );
    }
}
