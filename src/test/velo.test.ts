import { afterEach, describe, expect, it, vi } from 'vitest';
import { isVeiled, pauseForVeil } from '@/lib/velo';

afterEach(() => vi.unstubAllGlobals());

describe('el fondo de vidrio de las ventanas', () => {
  it('la marca se va recién con la última ventana, y soltar dos veces no descuenta de más', () => {
    const marks = new Set<string>();
    vi.stubGlobal('document', {
      documentElement: { setAttribute: (k: string) => marks.add(k), removeAttribute: (k: string) => marks.delete(k), hasAttribute: (k: string) => marks.has(k) },
    });
    const first = pauseForVeil();
    const second = pauseForVeil();
    first();
    first();
    expect(isVeiled()).toBe(true);
    second();
    expect(isVeiled()).toBe(false);
  });
});
