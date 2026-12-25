'use client';

import { TopBarAction } from '@/platform/ui/TopBar';
import { BiVolumeFull, BiVolumeMute } from 'react-icons/bi';
import { feedback } from './feedback';
import { setMuted, useMuted } from './sound-preference';

/** Mutes this device and remembers it. Belongs in a `<TopBar right>`, like every other action. */
export function SoundToggle() {
    const muted = useMuted();
    return (
        <TopBarAction
            icon={muted ? <BiVolumeMute size={18} /> : <BiVolumeFull size={18} />}
            label={muted ? 'Activar sonido' : 'Silenciar'}
            onPress={() => {
                setMuted(!muted);
                feedback('tap');
            }}
        />
    );
}
