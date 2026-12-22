import { describe, expect, it } from 'vitest';
import { tidy, groupName } from '../panel/components/charts/plainText';
import { clipRange } from '../panel/components/charts/builders/scatter';
import { buildDonut } from '../panel/components/charts/builders/donut';
import { normalizeChartPayload, PIE_MAX } from '../panel/components/charts/normalizer';

describe('títulos del motor en castellano llano', () => {
  it('cambia los técnicos por lo que dicen', () => {
    expect(tidy('Deteccion de Anomalias')).toBe('Lo que se sale de lo normal');
    expect(tidy('Detección de Anomalías')).toBe('Lo que se sale de lo normal');
    expect(tidy('Distribución de Segmentos')).toBe('Cuántas filas hay en cada grupo');
    expect(tidy('Evolucion Temporal de monto')).toBe('Monto en el tiempo');
    expect(tidy('Perfil: Ventas por Segmento')).toBe('Promedio de ventas en cada grupo');
  });
  it('deja como está lo que ya se lee bien', () => {
    expect(tidy('Suma semanal de monto')).toBe('Suma semanal de monto');
    expect(tidy('La mayoria de registros se concentra en el rango 0 - 22.3K.')).toBe('La mayoría de registros se concentra en el rango 0 - 22,3 mil.');
    expect(tidy('La distribucion de segmentos cambia')).toBe('La distribución de segmentos cambia');
  });
  it('nombra los grupos como la app', () => {
    expect(groupName('Segmento Estrella')).toBe('Grupo estrella');
    expect(groupName('Segmento en Riesgo')).toBe('Grupo en riesgo');
    expect(groupName('Segmento 8')).toBe('Grupo 8');
  });
});

describe('eje de los valores raros', () => {
  const normales = Array.from({ length: 300 }, (_, i) => 10_000 + (i % 50) * 1_000);
  it('se corta cerca de los normales cuando unos pocos gigantes los aplastan', () => {
    const r = clipRange([...normales, 3_448_355, 2_900_000])!;
    expect(r).not.toBeNull();
    expect(r.max).toBeLessThan(200_000);
    expect(r.min).toBeLessThanOrEqual(10_000);
  });
  it('queda entero cuando todo entra', () => {
    expect(clipRange(normales)).toBeNull();
    expect(clipRange([...normales, 80_000])).toBeNull();
  });
});

describe('los tramos de un histograma tienen su propio orden', () => {
  it('también con miles y millones', async () => {
    const { hasOwnOrder } = await import('../panel/components/charts/helpers');
    expect(hasOwnOrder(['0 a 22,3K', '89,2K a 111,5K', '156,1K a 3,8M'])).toBe(true);
    expect(hasOwnOrder(['0 a 22,3 mil', '89,2 mil a 111,5 mil', '156,1 mil a 3,8 M'])).toBe(true);
    expect(hasOwnOrder(['Kiosco 24', 'Maxi Ahorro'])).toBe(false);
  });
});

describe('torta en celular', () => {
  const ctx = (width: number) => ({
    dataset: { dimensions: ['categoria', 'filas'], source: [{ categoria: 'Electrónica', filas: 38 }, { categoria: 'Hogar', filas: 31 }, { categoria: 'Indumentaria', filas: 31 }] },
    palette: {}, width,
  }) as any;
  it('en un gráfico angosto se achica y deja los nombres afuera, con su flecha', () => {
    const o: any = {};
    buildDonut(o, ctx(320));
    expect(o.series[0].label.show).toBe(true);
    expect(o.series[0].radius).toEqual(['24%', '38%']);
    expect(o.series[0].labelLine).toBeDefined();
  });
  it('en uno ancho queda como siempre', () => {
    const o: any = {};
    buildDonut(o, ctx(600));
    expect(o.series[0].radius).toEqual(['34%', '60%']);
    expect('labelLine' in o.series[0]).toBe(false);
  });
});

describe('torta con muchas partes', () => {
  const torta = (n: number) => normalizeChartPayload({
    dataset: { dimensions: ['zona', 'filas'], source: Array.from({ length: n }, (_, i) => ({ zona: `Zona ${i + 1}`, filas: 10 + i })) },
    layoutDirectives: { chartType: 'Donut' },
  })!;
  it('hasta 5 sigue siendo torta', () => {
    expect(torta(PIE_MAX).layoutDirectives.chartType).toBe('Donut');
  });
  it('con más pasa a barras horizontales', () => {
    const c = torta(PIE_MAX + 1);
    expect(c.layoutDirectives.chartType).toBe('HorizontalBar');
    expect([c.layoutDirectives.xAxisType, c.layoutDirectives.yAxisType]).toEqual(['value', 'category']);
  });
});
