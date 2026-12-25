'use client';

import { Component, ReactNode } from 'react';
import { RoomError } from './RoomError';

interface Props {
    children: ReactNode;
    /** Optional custom fallback; defaults to a friendly reload card. */
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
}

/**
 * Catches render errors in a phone game screen so an unexpected state shape never white-screens
 * the whole app — the player gets a friendly "algo ha fallado" card with a reload instead of a
 * blank page. Defense in depth: the room API already rejects malformed/oversized state and gates
 * writes behind the host token, but a phone should still degrade gracefully whatever it receives.
 */
export class ErrorBoundary extends Component<Props, State> {
    state: State = { hasError: false };

    static getDerivedStateFromError(): State {
        return { hasError: true };
    }

    componentDidCatch(error: unknown): void {
        console.error('[ErrorBoundary] phone screen crashed:', error);
    }

    private readonly reset = (): void => {
        // Live game state comes from polling, so a full reload is the most reliable recovery.
        if (typeof window !== 'undefined') window.location.reload();
    };

    render(): ReactNode {
        if (!this.state.hasError) return this.props.children;
        if (this.props.fallback) return this.props.fallback;
        return (
            <RoomError
                emoji="😵‍💫"
                title="Algo ha fallado"
                message="La partida ha tenido un problema. Vuelve a cargar para reconectar."
                onRetry={this.reset}
                retryLabel="Recargar"
            />
        );
    }
}
