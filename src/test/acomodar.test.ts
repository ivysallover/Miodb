import { describe, expect, it } from 'vitest';
import { acomodar, medidas, type Tamano } from '@/components/dashboard/acomodar';

/** Cuántas quedaron en cada fila, leyendo los anchos en orden. */
const filas = (anchos: number[], total: number, espacio = 10) => {
  const out: number[] = [];
  let usado = Infinity;
  for (const a of anchos) {
    if (usado + espacio + a > total) {
      out.push(1);
      usado = a;
    } else {
      out[out.length - 1]++;
      usado += espacio + a;
    }
  }
  return out;
};

describe('cómo se acomodan las tarjetas', () => {
  it('en una ventana ancha suben las de abajo en lugar de estirarse', () => {
    const cards = [560, 400, 400, 560];
    expect(filas(acomodar(cards, 990, 10), 990)).toEqual([2, 2]);
    expect(filas(acomodar(cards, 1900, 10), 1900)).toEqual([4]);
  });
  it('no deja una sola al final si se pueden repartir parejo', () => {
    expect(filas(acomodar([360, 360, 360, 360, 360, 360], 1500, 10), 1500)).toEqual([3, 3]);
    expect(filas(acomodar([300, 300, 300, 300], 900, 10), 900)).toEqual([2, 2]);
  });
  it('cada fila llena el ancho, sin pasarse', () => {
    const anchos = acomodar([560, 400, 400], 1660, 12);
    const suma = anchos.reduce((a, b) => a + b, 0) + 24;
    expect(suma).toBeLessThanOrEqual(1660);
    expect(suma).toBeGreaterThan(1655);
  });
  it('la que va de lado a lado queda sola, y en una ventana angosta van de a una', () => {
    expect(acomodar([400, Infinity, 400], 900, 10)).toEqual([900, 900, 900]);
    expect(acomodar([400, 400], 360, 10)).toEqual([360, 360]);
  });
  it('en una pantalla más grande no entran más gráficos, crecen: tres en chico, dos en normal, uno en grande', () => {
    const porFila = (t: Tamano, ancho: number) => {
      const m = medidas(t, ancho);
      return filas(acomodar(Array(6).fill(8 * m.doceavo), ancho, 12, Array(6).fill(m.minimo(8))), ancho, 12);
    };
    for (const ancho of [1200, 1650, 2300]) {
      expect(porFila('chico', ancho)).toEqual([3, 3]);
      expect(porFila('normal', ancho)).toEqual([2, 2, 2]);
      expect(porFila('grande', ancho)).toEqual([1, 1, 1, 1, 1, 1]);
    }
  });
});
