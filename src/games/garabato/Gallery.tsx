'use client';

import { Button, IconButton } from '@/platform/ui/Button';
import { Surface } from '@/platform/ui/Surface';
import { useState } from 'react';
import { BiDownload } from 'react-icons/bi';
import type { GarabatoState } from './domain';
import { SketchView } from './Drawing';
import { acc } from './look';
import { nameOf } from './parts';
import { type Picture, savePictures } from './save-image';

/** Every drawing of the game with its real title. `album` holds the strokes by id. */
export function Gallery({
    state,
    album,
}: {
    state: GarabatoState;
    album: Readonly<Record<string, string>>;
}) {
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const pictures = state.gallery.flatMap(({ id, title, artist }): Picture[] =>
        album[id] ? [{ id, title, artist: nameOf(state, artist), strokes: album[id] }] : [],
    );
    const missing = state.gallery.length - pictures.length;

    const save = async (chosen: Picture[]) => {
        setSaving(true);
        setFailed(!(await savePictures(chosen)));
        setSaving(false);
    };

    if (state.gallery.length === 0) {
        return <p className="text-gray-300">Aquí no ha dibujado nadie. Arte conceptual.</p>;
    }
    return (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-3">
            <ul className="grid min-h-0 w-full flex-1 auto-rows-max grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 tv:grid-cols-4">
                {pictures.map((picture) => (
                    <li key={picture.id}>
                        <Surface tone="inset" radius="2xl" className="flex h-full flex-col p-2">
                            <SketchView strokes={picture.strokes} label={picture.title} />
                            <div className="flex flex-1 items-start justify-between gap-1 pt-2 text-left">
                                <p className="min-w-0 break-words text-sm font-semibold leading-snug text-white tv:text-lg">
                                    {picture.title}
                                    <span className="block text-xs font-normal text-gray-400 tv:text-sm">
                                        de {picture.artist}
                                    </span>
                                </p>
                                <IconButton
                                    aria-label={`Guardar «${picture.title}»`}
                                    isDisabled={saving}
                                    onPress={() => void save([picture])}
                                >
                                    <BiDownload size={20} />
                                </IconButton>
                            </div>
                        </Surface>
                    </li>
                ))}
            </ul>
            {failed && (
                <p role="status" className="text-sm text-amber-300">
                    No se ha podido guardar. Siempre os quedará la captura de pantalla.
                </p>
            )}
            <Button
                variant="accent"
                accentClass={acc.solidButton}
                className="w-full max-w-xs shrink-0"
                isDisabled={saving || missing > 0}
                onPress={() => void save(pictures)}
            >
                {missing > 0
                    ? 'Descolgando los cuadros…'
                    : saving
                      ? 'Preparando la imagen…'
                      : 'Guardar la galería'}
            </Button>
        </div>
    );
}
