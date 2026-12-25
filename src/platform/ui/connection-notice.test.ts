import { connectionNotice } from '@/platform/ui/connection-notice';
import { describe, expect, it } from 'vitest';

describe('connectionNotice', () => {
    it('is silent while the game is getting through', () => {
        expect(connectionNotice('live', false)).toBeNull();
        expect(connectionNotice('polling', false)).toBeNull();
        expect(connectionNotice('live', true)).toBeNull();
    });

    it('names a cut and the way back from it', () => {
        expect(connectionNotice('offline', false)).toBe('Sin conexión');
        expect(connectionNotice('offline', true)).toBe('Sin conexión');
        expect(connectionNotice('polling', true)).toBe('Reconectando…');
    });
});
