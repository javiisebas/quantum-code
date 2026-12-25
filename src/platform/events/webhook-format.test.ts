import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { RoomEvent } from './room-event';
import { eventMessage, parseTargets, signBody, webhookBody, webhookKind } from './webhook-format';

const event: RoomEvent = {
    id: 'delivery-1',
    type: 'game.started',
    game: 'bomba',
    code: 123456,
    at: 1_700_000_000_000,
    meta: { players: 5 },
};

describe('webhookKind', () => {
    it.each([
        ['https://discord.com/api/webhooks/1/token', 'discord'],
        ['https://canary.discord.com/api/webhooks/1/token', 'discord'],
        ['https://discordapp.com/api/webhooks/1/token', 'discord'],
        ['https://hooks.slack.com/services/T/B/x', 'slack'],
        ['https://example.com/hook', 'json'],
        // Names that only look like theirs get the signed JSON, never the chat format.
        ['https://notdiscord.com/hook', 'json'],
        ['https://discord.com.example.com/hook', 'json'],
        ['https://example.com/hooks.slack.com', 'json'],
    ])('%s → %s', (url, kind) => {
        expect(webhookKind(new URL(url))).toBe(kind);
    });
});

describe('parseTargets', () => {
    it('is empty when nothing is configured', () => {
        expect(parseTargets(undefined)).toEqual({ targets: [], invalid: 0 });
        expect(parseTargets(' , ')).toEqual({ targets: [], invalid: 0 });
    });

    it('splits, trims, removes repeats and counts what is not an http address', () => {
        const { targets, invalid } = parseTargets(
            'https://a.test/x, https://b.test/y,https://a.test/x,nope,ftp://c.test',
        );
        expect(targets.map((url) => url.href)).toEqual(['https://a.test/x', 'https://b.test/y']);
        expect(invalid).toBe(2);
    });
});

describe('eventMessage', () => {
    it('names the game and counts the players', () => {
        const message = eventMessage(event);
        expect(message).toContain('La Bomba');
        expect(message).toContain('5 jugadores');
        expect(message).toContain('123456');
    });

    it('agrees in number and survives missing meta and unknown games', () => {
        expect(eventMessage({ ...event, meta: { players: 1 } })).toContain('1 jugador!');
        expect(eventMessage({ ...event, meta: undefined })).toContain('¡Empieza La Bomba!');
        expect(eventMessage({ ...event, game: 'otro' })).toContain('otro');
    });
});

describe('webhookBody', () => {
    it('sends the event itself to a plain address', () => {
        expect(JSON.parse(webhookBody('json', event))).toEqual(event);
    });

    it('speaks the format of Discord and Slack', () => {
        expect(JSON.parse(webhookBody('discord', event))).toEqual({
            content: eventMessage(event),
            allowed_mentions: { parse: [] },
        });
        expect(JSON.parse(webhookBody('slack', event))).toEqual({ text: eventMessage(event) });
    });
});

describe('signBody', () => {
    it('is the HMAC-SHA256 of timestamp.body', () => {
        const expected = createHmac('sha256', 's3cret').update('1700000000.{"a":1}').digest('hex');
        expect(signBody('s3cret', '1700000000', '{"a":1}')).toBe(`sha256=${expected}`);
    });

    it('changes with the timestamp, the body and the secret', () => {
        const signatures = [
            signBody('a', '1', 'x'),
            signBody('b', '1', 'x'),
            signBody('a', '2', 'x'),
            signBody('a', '1', 'y'),
        ];
        expect(new Set(signatures).size).toBe(signatures.length);
    });
});
