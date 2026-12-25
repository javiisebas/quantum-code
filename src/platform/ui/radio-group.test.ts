import { radioTarget } from '@/platform/ui/radio-group';
import { describe, expect, it } from 'vitest';

const items = [{ value: 1 }, { value: 2, disabled: true }, { value: 3 }, { value: 4 }];

describe('radioTarget', () => {
    it('moves with either pair of arrows, skipping what is disabled', () => {
        expect(radioTarget(items, 1, 'ArrowRight')).toBe(3);
        expect(radioTarget(items, 1, 'ArrowDown')).toBe(3);
        expect(radioTarget(items, 3, 'ArrowLeft')).toBe(1);
        expect(radioTarget(items, 3, 'ArrowUp')).toBe(1);
    });

    it('wraps around both ends', () => {
        expect(radioTarget(items, 4, 'ArrowRight')).toBe(1);
        expect(radioTarget(items, 1, 'ArrowLeft')).toBe(4);
    });

    it('jumps to the ends', () => {
        expect(radioTarget(items, 3, 'Home')).toBe(1);
        expect(radioTarget(items, 3, 'End')).toBe(4);
    });

    it('ignores other keys and groups with nothing to choose', () => {
        expect(radioTarget(items, 1, 'Enter')).toBeNull();
        expect(radioTarget([{ value: 1, disabled: true }], 1, 'ArrowRight')).toBeNull();
    });
});
