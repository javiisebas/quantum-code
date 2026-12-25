import { initialOf } from '@/platform/ui/initial-of';
import { describe, expect, it } from 'vitest';

describe('initialOf', () => {
    it('takes the first visible character', () => {
        expect(initialOf('  ana')).toBe('a');
        expect(initialOf('🦊 Leo')).toBe('🦊');
        expect(initialOf('   ')).toBe('?');
    });
});
