import { describe, expect, it } from 'vitest';
import { SOBRIAS, oklch, soberVars, type Sobria } from '../lib/sobrias';

const lch = (v: string) => oklch(v.split(' ').map(Number) as [number, number, number]);

describe('paletas sobrias', () => {
  it('cada superficie tiene la misma claridad en todas las paletas (la escalera de planos no cambia)', () => {
    for (const name of ['ink', 'surface-dark', 'night-4', 'night', 'soft', 'well']) {
      const ls = (Object.keys(SOBRIAS) as Sobria[]).map((id) => lch(soberVars(id)[`--pal-${name}`])[0]);
      expect(Math.max(...ls) - Math.min(...ls), name).toBeLessThan(0.01);
    }
  });
  it('en oscuro: tinta < bloque < menú, y el bloque tiene el tono de la paleta (no es gris)', () => {
    for (const id of Object.keys(SOBRIAS) as Sobria[]) {
      const v = soberVars(id);
      const [ink, block, slab] = ['ink', 'surface-dark', 'night-4'].map((k) => lch(v[`--pal-${k}`])[0]);
      expect(ink).toBeLessThan(block);
      expect(block).toBeLessThan(slab);
      if (id !== 'grafito') expect(lch(v['--pal-surface-dark'])[1], id).toBeGreaterThan(0.015);
    }
  });
});
