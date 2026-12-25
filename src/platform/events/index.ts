/**
 * Client-safe half of the room events. `webhooks` (server-only: node:crypto + env) must be
 * imported from its own module so it never reaches a browser bundle.
 */
export { reportGameEvent } from './report';
export type { EventMeta, GameEventType, RoomEvent, RoomEventType } from './room-event';
