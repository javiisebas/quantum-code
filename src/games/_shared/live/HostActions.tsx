'use client';

import { Button } from '@/platform/ui/Button';

/**
 * The host's controls for the moment the game is in: one action that moves it on and, under it,
 * the ways out. The same row on the shared board and on the host's own phone.
 */
export function HostActions({
    primary,
    secondary = [],
}: {
    primary?: { label: string; onPress: () => void; isDisabled?: boolean; accentClass: string };
    secondary?: { label: string; onPress: () => void; isDisabled?: boolean }[];
}) {
    if (!primary && secondary.length === 0) return null;
    return (
        <div className="flex w-full shrink-0 flex-col items-center gap-2">
            {primary && (
                <Button
                    variant="accent"
                    accentClass={primary.accentClass}
                    className="w-full max-w-xs"
                    isDisabled={primary.isDisabled}
                    onPress={primary.onPress}
                >
                    {primary.label}
                </Button>
            )}
            {secondary.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2">
                    {secondary.map(({ label, onPress, isDisabled }) => (
                        <Button
                            key={label}
                            variant="secondary"
                            size="md"
                            isDisabled={isDisabled}
                            onPress={onPress}
                        >
                            {label}
                        </Button>
                    ))}
                </div>
            )}
        </div>
    );
}
