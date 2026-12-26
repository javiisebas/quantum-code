'use client';

import type { GameContent, GameManifest, GameSetting } from '@/games/types';
import { Button } from '@/platform/ui/Button';
import { ControlLabel } from '@/platform/ui/ControlLabel';
import { Eyebrow } from '@/platform/ui/Eyebrow';
import { Segmented } from '@/platform/ui/Segmented';
import { Stepper } from '@/platform/ui/Stepper';
import { Switch } from '@/platform/ui/Switch';
import { TextArea } from '@/platform/ui/TextInput';
import { ClassnameHelper } from '@/platform/util/classnames';
import { ModalBody, ModalFooter, ModalHeader } from '@heroui/react';
import { ReactNode, useEffect, useId, useRef, useState } from 'react';
import {
    MAX_CUSTOM_TEXT,
    resolveDeck,
    type CustomCards,
    type OptionPreferences,
    type SettingValue,
} from './preferences';

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-3">
            <Eyebrow as="h2">{title}</Eyebrow>
            {children}
        </section>
    );
}

function SettingField({
    setting,
    value,
    accentClass,
    onChange,
}: {
    setting: GameSetting;
    value: SettingValue;
    accentClass: string;
    onChange: (value: SettingValue) => void;
}) {
    const id = useId();
    switch (setting.kind) {
        case 'toggle':
            return (
                <Switch
                    checked={value === true}
                    onChange={onChange}
                    label={setting.label}
                    hint={setting.hint}
                    accentClass={accentClass}
                />
            );
        case 'number':
            return (
                <Stepper
                    value={typeof value === 'number' ? value : setting.default}
                    min={setting.min}
                    max={setting.max}
                    step={setting.step}
                    unit={setting.unit}
                    onChange={onChange}
                    label={setting.label}
                    hint={setting.hint}
                />
            );
        case 'choice':
            return (
                <div className="flex flex-col gap-2">
                    <ControlLabel
                        id={`${id}-label`}
                        hintId={`${id}-hint`}
                        label={setting.label}
                        hint={setting.hint}
                    />
                    <Segmented
                        options={setting.options}
                        value={typeof value === 'string' ? value : setting.default}
                        onChange={onChange}
                        accentClass={accentClass}
                        aria-label={setting.label}
                        aria-describedby={setting.hint ? `${id}-hint` : undefined}
                    />
                </div>
            );
    }
}

function CustomCount<T>({ cards, maxItems }: { cards: CustomCards<T>; maxItems: number }) {
    const [firstRejected] = cards.rejected;
    const problems = [
        cards.rejected.length > 0 && plural(cards.rejected.length, 'no vale', 'no valen'),
        cards.repeated > 0 && plural(cards.repeated, 'repetida', 'repetidas'),
        cards.overflow > 0 && `${cards.overflow} de más (el máximo es ${maxItems})`,
    ].filter((problem) => problem !== false);

    return (
        <div className="flex flex-col gap-0.5 text-xs" aria-live="polite">
            <p>
                <span className={cards.items.length > 0 ? 'text-emerald-300' : 'text-gray-400'}>
                    {plural(cards.items.length, 'línea válida', 'líneas válidas')}
                </span>
                {problems.length > 0 && (
                    <span className="text-amber-300"> · {problems.join(' · ')}</span>
                )}
            </p>
            {firstRejected && (
                <p className="truncate text-gray-400">Revisa esta: «{firstRejected}»</p>
            )}
        </div>
    );
}

/**
 * The inside of the «Opciones» window. Every change applies at once, so closing it any way keeps
 * it. The modal holds this element as it was when it opened, which is why the draft lives here.
 */
export function OptionsPanel<T>({
    manifest,
    content,
    initial,
    accentClass,
    onChange,
    onDone,
}: {
    manifest: GameManifest;
    content: GameContent<T> | undefined;
    initial: OptionPreferences;
    accentClass: string;
    onChange: (preferences: OptionPreferences) => void;
    onDone: () => void;
}) {
    const [draft, setDraft] = useState(initial);
    const [typing, setTyping] = useState(false);
    const customRef = useRef<HTMLDivElement>(null);
    const customId = useId();

    const update = (patch: Partial<OptionPreferences>) => {
        const next = { ...draft, ...patch };
        setDraft(next);
        onChange(next);
    };

    // The on-screen keyboard shrinks the window after the field takes focus, so the browser's own
    // scroll into view happens too early.
    useEffect(() => {
        const viewport = window.visualViewport;
        if (!typing || !viewport) return;
        const reveal = () => customRef.current?.scrollIntoView({ block: 'nearest' });
        viewport.addEventListener('resize', reveal);
        return () => viewport.removeEventListener('resize', reveal);
    }, [typing]);

    const settings = manifest.settings ?? [];
    const packs = content ? (manifest.packs ?? []) : [];
    const custom = content?.custom;
    const deck = resolveDeck(manifest, content, draft);
    const minItems = content?.minItems ?? 0;

    return (
        <div className="flex max-h-[min(44rem,calc(var(--visual-viewport-height,100dvh)-1rem))] flex-col sm:max-h-[min(44rem,calc(var(--visual-viewport-height,100dvh)-8rem))]">
            <ModalHeader className="flex shrink-0 items-center gap-3 pb-3 text-white">
                <span className="text-2xl" aria-hidden="true">
                    {manifest.emoji}
                </span>
                <div className="flex min-w-0 flex-col">
                    <span className="text-lg font-bold">Opciones</span>
                    <span className="truncate text-xs font-medium text-gray-400">
                        {manifest.name} · para la próxima partida
                    </span>
                </div>
            </ModalHeader>

            <ModalBody className="min-h-0 gap-6 overflow-y-auto overscroll-contain pb-4">
                {settings.length > 0 && (
                    <Section title="Ajustes">
                        {settings.map((setting) => (
                            <SettingField
                                key={setting.id}
                                setting={setting}
                                value={draft.settings[setting.id] ?? setting.default}
                                accentClass={accentClass}
                                onChange={(value) =>
                                    update({ settings: { ...draft.settings, [setting.id]: value } })
                                }
                            />
                        ))}
                    </Section>
                )}

                {packs.length > 0 && (
                    <Section title="Packs">
                        {packs.map((pack) => {
                            const size = plural(
                                content?.packs[pack.id]?.length ?? 0,
                                'carta',
                                'cartas',
                            );
                            return (
                                <Switch
                                    key={pack.id}
                                    checked={deck.activePacks.includes(pack.id)}
                                    onChange={(on) => {
                                        const others = draft.packs.filter((id) => id !== pack.id);
                                        update({ packs: on ? [...others, pack.id] : others });
                                    }}
                                    label={pack.label}
                                    hint={pack.hint ? `${size} · ${pack.hint}` : size}
                                    accentClass={accentClass}
                                />
                            );
                        })}
                        {deck.fallback && (
                            <p className="text-sm leading-snug text-amber-300" role="status">
                                {`Hacen falta al menos ${plural(minItems, 'carta', 'cartas')}. «${packs[0].label}» sigue activado hasta que añadas más.`}
                            </p>
                        )}
                    </Section>
                )}

                {custom && (
                    <Section title="Lo vuestro">
                        <div ref={customRef} className="flex scroll-my-2 flex-col gap-2">
                            <p id={customId} className="text-sm leading-snug text-gray-400">
                                {custom.help}
                            </p>
                            <TextArea
                                align="left"
                                rows={4}
                                maxLength={MAX_CUSTOM_TEXT}
                                value={draft.customText}
                                placeholder={custom.placeholder}
                                aria-label="Lo vuestro, una idea por línea"
                                aria-describedby={customId}
                                autoCapitalize="sentences"
                                onFocus={() => setTyping(true)}
                                onBlur={() => setTyping(false)}
                                onChange={(event) => update({ customText: event.target.value })}
                            />
                            <CustomCount cards={deck.custom} maxItems={custom.maxItems} />
                        </div>
                    </Section>
                )}
            </ModalBody>

            {/* With the keyboard open a phone has room for the text or for this button, not both. */}
            <ModalFooter
                className={ClassnameHelper.join('shrink-0 pt-3', typing && 'hidden sm:flex')}
            >
                <Button variant="accent" accentClass={accentClass} fullWidth onPress={onDone}>
                    Listo
                </Button>
            </ModalFooter>
        </div>
    );
}
