import { describe, expect, it } from 'vitest';
import { leyenda } from '@panel/components/charts/leyenda';

const ctx = (chartType: string, filas = 3) => ({
  payload: { layoutDirectives: { chartType } },
  palette: { text: '#111', violet: '#2E6B3A', red: '#C8372D' },
  seriesColors: ['#2E6B3A'],
  dataset: { source: Array(filas).fill({}) },
}) as any;
const nombres = (o: any) => o.legend.data.map((d: any) => d.name.replace('\u200b', ''));

describe('leyenda', () => {
  it('distingue el trazo de la proyección y la franja del rango', () => {
    const o: any = { series: [], grid: { bottom: 20 } };
    leyenda(o, ctx('FanChart'));
    expect(nombres(o)).toEqual(['Histórico', 'Proyección', 'Rango esperado']);
    expect(new Set(o.legend.data.map((d: any) => d.icon)).size).toBe(3);
    expect(o.grid.bottom).toBe(50);
  });

  it('nombra la medida en un gráfico de una sola serie', () => {
    const o: any = { series: [], yAxis: { name: 'Suma semanal de monto' } };
    leyenda(o, ctx('LineChart'));
    expect(nombres(o)).toEqual(['Suma semanal de monto']);
    const b: any = { series: [], xAxis: { name: 'Monto' } };
    leyenda(b, ctx('HorizontalBar'));
    expect(nombres(b)).toEqual(['El más alto', 'Monto']);
  });

  it('respeta la leyenda que el gráfico ya trae', () => {
    const o: any = { series: [], legend: { show: true } };
    leyenda(o, ctx('LineChart'));
    expect(o.legend).toEqual({ show: true });
  });
});
