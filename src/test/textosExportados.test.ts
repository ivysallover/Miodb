import { describe, expect, it } from 'vitest';
import { buildModel } from '@/components/dashboard/insights';
import { explanation, headline } from '@/components/dashboard/PorQue';

// Los textos que salen en la página impresa, el mail y la presentación: cada cifra una vez, con su unidad.
const day = 86_400_000;
const start = new Date(2025, 0, 6).getTime();
const line = {
  chartId: 'trend',
  metadata: { title: 'Suma semanal de monto' },
  layoutDirectives: { chartType: 'LineChart' },
  dataset: { dimensions: ['fecha', 'monto'], source: Array.from({ length: 20 }, (_, i) => ({ fecha: new Date(start + i * 7 * day).toISOString().slice(0, 10), monto: 1000 + i * 50 })) },
};
const bar = {
  chartId: 'cmp',
  metadata: { title: 'Promedio de monto por producto' },
  layoutDirectives: { chartType: 'HorizontalBar' },
  dataset: { dimensions: ['producto', 'monto'], source: [{ producto: 'Yerba', monto: 300 }, { producto: 'Azúcar', monto: 100 }] },
};
const forecast = { chartData: { dataset: { dimensions: ['date', 'historical', 'forecast'], source: [{ date: '2025-06-01', forecast: 10, lower: 8, upper: 12 }] } }, metrics: { mape: 10 } };

describe('textos de lo que se exporta', () => {
  it('dice la unidad de la serie', () => {
    const m = buildModel({ charts: [line] });
    expect(m.findings[0].text).toMatch(/^Monto por semana subió entre /i);
  });

  it('dice cuando compara promedios', () => {
    const m = buildModel({ charts: [line, bar] });
    expect(m.findings.find((f) => f.tag === 'Dónde está la diferencia')?.text).toContain('en el promedio de monto');
    expect(m.steps.find((s) => s.title.startsWith('Compará'))?.text).toContain('el promedio de monto');
  });

  it('no repite en los pasos el rango que ya dice un hallazgo', () => {
    const m = buildModel({ charts: [line], forecast });
    expect(m.findings.some((f) => f.tag === 'Qué viene')).toBe(true);
    expect(m.steps.find((s) => s.title === 'Planificá con el rango')?.text).toBe('Usá el piso y el techo de la estimación, no el número exacto.');
  });

  it('pone los nombres de columna legibles en por qué cambió', () => {
    const v = {
      periodo: 'mes', columna: 'monto_total', diferencia: -150, variacion: -0.12,
      antes: { desde: '2025-11-01', hasta: '2025-11-30', total: 1250 }, despues: { desde: '2025-12-01', hasta: '2025-12-31', total: 1100 },
      categorias: [{ nombre: 'zona_venta', explica: 1, valores: [{ valor: 'Norte', antes: 200, despues: 50, diferencia: -150, estado: 'igual' }], nuevos: { cantidad: 0, suma: 0 }, perdidos: { cantidad: 0, suma: 0 } }],
    } as never;
    expect(headline(v)).toContain('«monto total»');
    expect(explanation(v, (v as { categorias: never[] }).categorias[0])).toContain('por «zona venta»');
  });
});
