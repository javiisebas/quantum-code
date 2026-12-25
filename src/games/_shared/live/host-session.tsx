'use client';

import { ConfirmModal } from '@/platform/ui/ConfirmModal';
import { useModal } from '@/platform/ui/modal-context';
import { TopBarAction } from '@/platform/ui/TopBar';
import { createContext, ReactNode, useContext } from 'react';
import { BiGroup } from 'react-icons/bi';

/**
 * What the shared top bars need to know on the device that runs the game. By context, like the
 * manifest: `<LiveBoard>` and `<PhoneStage>` are rendered from many places, and a phone that is
 * only playing has no session to go back with, so it shows nothing.
 */
interface HostSessionValue {
    toLobby: () => void;
    /** Nothing left to lose: leaving needs no confirmation. */
    finished: boolean;
}

const HostSessionContext = createContext<HostSessionValue | null>(null);

export function HostSessionProvider({
    children,
    ...value
}: HostSessionValue & { children: ReactNode }) {
    return <HostSessionContext.Provider value={value}>{children}</HostSessionContext.Provider>;
}

/** The host's way out of a running game, back to the lobby with the same people. */
export function BackToLobbyAction() {
    const session = useContext(HostSessionContext);
    const { openModal } = useModal();
    if (!session) return null;
    const { toLobby, finished } = session;
    return (
        <TopBarAction
            icon={<BiGroup size={18} />}
            label="Volver a la sala"
            onPress={() =>
                finished
                    ? toLobby()
                    : openModal(
                          <ConfirmModal
                              title="¿Volver a la sala?"
                              message="La partida se acaba aquí. Seguís todos dentro: puede entrar más gente y puedes cambiar las opciones."
                              confirmLabel="Volver a la sala"
                              cancelLabel="Seguir jugando"
                              onConfirm={toLobby}
                          />,
                      )
            }
        />
    );
}
