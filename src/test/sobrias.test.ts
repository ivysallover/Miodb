import { describe, expect, it } from 'vitest';
import { SOBRIAS, oklch, soberVars, type Sobria } from '../lib/sobrias';

const lch = (v: string) => oklch(v.split(' ').map(Number) as [number, number, number]);
const ids = Object.keys(SOBRIAS) as Sobria[];
const hueGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('paletas sobrias', () => {
  it('cada papel tiene la misma claridad en todas las paletas (la jerarquía no cambia, solo el color)', () => {
    for (const name of ['ink', 'surface-dark', 'night-4', 'night', 'night-3', 'soft', 'mute', 'well']) {
      const ls = ids.map((id) => lch(soberVars(id)[`--pal-${name}`])[0]);
      expect(Math.max(...ls) - Math.min(...ls), name).toBeLessThan(0.01);
    }
  });
  it('los bloques de color usan colores distintos de la paleta (no todo del mismo tono)', () => {
    for (const id of ids.filter((x) => x !== 'grafito')) {
      const v = soberVars(id);
      const hues = ['violet', 'night', 'night-3', 'night-2'].map((k) => lch(v[`--pal-${k}`]));
      const distinct = hues.filter((a, i) => a[1] > 0.02 && hues.slice(0, i).every((b) => b[1] <= 0.02 || hueGap(a[2], b[2]) > 0.3));
      expect(distinct.length, id).toBeGreaterThanOrEqual(3);
    }
  });
  it('en oscuro, un bloque de color se ve de color (no casi negro) y la base queda abajo', () => {
    for (const id of ids) {
      const v = soberVars(id);
      const [ink, block, slab] = ['ink', 'surface-dark', 'night-4'].map((k) => lch(v[`--pal-${k}`])[0]);
      expect(block).toBeLessThan(slab);
      expect(ink).toBeLessThan(0.25);
      for (const k of ['night', 'night-2', 'night-3']) expect(lch(v[`--pal-${k}`])[0], `${id} ${k}`).toBeGreaterThan(0.34);
    }
  });
});
