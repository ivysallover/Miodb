import { describe, expect, it } from 'vitest';
import { compact } from '@/components/escritorio/desktop';

describe('compact', () => {
  it('escribe los números grandes como se dicen acá, igual en cualquier navegador', () => {
    expect(compact(42_400_000_000)).toBe('42,4 mil M');
    expect(compact(151_900_000)).toBe('151,9 M');
    expect(compact(57_700)).toBe('57,7 mil');
    expect(compact(-2_500_000)).toBe('-2,5 M');
    expect(compact(6826.5)).toBe('6.827');
    expect(compact(12.34)).toBe('12,3');
  });
});
