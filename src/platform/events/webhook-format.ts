import { getManifest } from '@/games/registry';
import { createHmac } from 'node:crypto';
import type { RoomEvent } from './room-event';

/** Pure half of the webhooks: who we are talking to, what we say and how it is signed. */
export type WebhookKind = 'json' | 'discord' | 'slack';

const isHost = (hostname: string, domain: string): boolean =>
    hostname === domain || hostname.endsWith(`.${domain}`);

export const webhookKind = (url: URL): WebhookKind => {
    if (isHost(url.hostname, 'discord.com') || isHost(url.hostname, 'discordapp.com')) {
        return 'discord';
    }
    if (isHost(url.hostname, 'hooks.slack.com')) return 'slack';
    return 'json';
};

/** Split `QUANTUM_WEBHOOK_URL` into distinct http(s) targets, counting what had to be ignored. */
export const parseTargets = (raw: string | undefined): { targets: URL[]; invalid: number } => {
    const targets = new Map<string, URL>();
    let invalid = 0;
    for (const entry of (raw ?? '').split(',')) {
        const text = entry.trim();
        if (text === '') continue;
        const url = URL.canParse(text) ? new URL(text) : null;
        if (url && (url.protocol === 'https:' || url.protocol === 'http:')) {
            targets.set(url.href, url);
        } else {
            invalid += 1;
        }
    }
    return { targets: [...targets.values()], invalid };
};

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** One friendly line for a chat channel. */
export const eventMessage = ({ type, game, code, meta }: RoomEvent): string => {
    const manifest = getManifest(game);
    const name = manifest?.name ?? game;
    const emoji = manifest?.emoji ?? '🎲';
    const players = meta?.players ? ` con ${plural(meta.players, 'jugador', 'jugadores')}` : '';
    const rounds = meta?.rounds ? ` tras ${plural(meta.rounds, 'ronda', 'rondas')}` : '';

    switch (type) {
        case 'room.created':
            return `${emoji} Hay sala nueva de ${name}. Entra con el código ${code}.`;
        case 'game.started':
            return `${emoji} ¡Empieza ${name}${players}! Sala ${code}.`;
        case 'game.ended':
            return `${emoji} Se acabó la partida de ${name}${rounds}. Sala ${code}.`;
        case 'room.closed':
            return `${emoji} Se ha cerrado la sala ${code} de ${name}.`;
    }
};

export const webhookBody = (kind: WebhookKind, event: RoomEvent): string => {
    switch (kind) {
        case 'discord':
            return JSON.stringify({
                content: eventMessage(event),
                allowed_mentions: { parse: [] },
            });
        case 'slack':
            return JSON.stringify({ text: eventMessage(event) });
        case 'json':
            return JSON.stringify(event);
    }
};

/** `sha256=<hex>` over `timestamp.body`; signing the timestamp is what stops a replay. */
export const signBody = (secret: string, timestamp: string, body: string): string =>
    `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
