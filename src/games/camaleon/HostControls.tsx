'use client';

import { HostActions } from '../_shared/live/HostActions';
import { speakingSeat } from './domain';
import { acc } from './look';
import { nameOf } from './parts';
import type { CamaleonEngine } from './use-camaleon-engine';

/**
 * What the host can do at each moment, on the shared board or under the host's own player view.
 * Whatever waits for somebody has a way on here, in case that somebody has left.
 */
export function HostControls({ engine, me }: { engine: CamaleonEngine; me?: number }) {
    const { state } = engine;
    const answers = state.ready.length;
    switch (state.phase) {
        case 'pick':
            return (
                <HostActions
                    secondary={[{ label: 'Que decida la suerte', onPress: engine.pickForThem }]}
                />
            );
        case 'clues': {
            const speaker = speakingSeat(state);
            const move =
                state.clueMode === 'typed'
                    ? [
                          {
                              label: answers === 0 ? 'Esperando palabras' : 'No esperar más',
                              onPress: engine.closeWords,
                              isDisabled: answers === 0,
                          },
                      ]
                    : speaker === null || speaker === me
                      ? []
                      : [
                            {
                                label: `${nameOf(state, speaker)} ya ha hablado`,
                                onPress: engine.passTurn,
                            },
                        ];
            const theme = engine.canRedeal ? [{ label: 'Otro tema', onPress: engine.redeal }] : [];
            return <HostActions secondary={[...move, ...theme]} />;
        }
        case 'vote':
            return (
                <HostActions
                    secondary={[
                        {
                            label:
                                answers === 0 ? 'Esperando el primer voto' : 'Cerrar la votación',
                            onPress: engine.closeVote,
                            isDisabled: answers === 0,
                        },
                    ]}
                />
            );
        case 'guess':
            return state.chameleon === me ? null : (
                <HostActions
                    secondary={[
                        {
                            label: `${nameOf(state, state.chameleon)} no contesta`,
                            onPress: engine.giveUpGuess,
                        },
                    ]}
                />
            );
        case 'result':
            return (
                <HostActions
                    primary={{
                        label: engine.over ? 'Ver el resultado final' : 'Siguiente ronda',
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
