'use client';

import { useSyncExternalStore } from 'react';
import { connectionStatus, onConnectionStatus } from './room-connections';
import type { ConnectionStatus } from './signal-connection';

const onServer = (): ConnectionStatus => 'live';

/**
 * How this device is hearing from the room: `live`, `polling` (it works, a second or two late) or
 * `offline`. A cut that mends itself within a few seconds is never reported.
 */
export const useConnection = (): ConnectionStatus =>
    useSyncExternalStore(onConnectionStatus, connectionStatus, onServer);
