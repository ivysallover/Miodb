import type { ChartBuildContext } from './types';

type Muestra = { nombre: string; color: string; forma: keyof typeof ICONO; tenue?: boolean };
const ICONO = {
  barra: 'roundRect',
  punto: 'circle',
  linea: 'path://M0 4h24v3H0z',
  punteada: 'path://M0 4h6v3H0zM9 4h6v3H9zM18 4h6v3H18z',
};

/** Qué es cada color y cada trazo del gráfico, también cuando tiene una sola serie. */
const muestras = (o: any, { payload, palette, seriesColors, isDark, dataset }: ChartBuildContext): Muestra[] => {
  const type = payload.layoutDirectives.chartType;
  const across = type === 'HorizontalBar' || type === 'Tornado';
  const measure = (across ? o.xAxis : o.yAxis)?.name || 'Valor';
  const has = (name: string) => o.series.some((s: any) => s.name === name);
  switch (type) {
    case 'FanChart':
      return [
        { nombre: 'Histórico', color: palette.text, forma: 'linea' },
        { nombre: 'Proyección', color: palette.violet, forma: 'punteada' },
        { nombre: 'Rango esperado', color: palette.violet, forma: 'barra', tenue: true },
      ];
    case 'HorizontalBar':
      return [
        ...(dataset.source.length > 1 ? [{ nombre: 'El más alto', color: palette.violet, forma: 'barra' as const }] : []),
        { nombre: measure, color: dataset.source.length > 1 ? `${palette.violet}66` : palette.violet, forma: 'barra' },
      ];
    case 'Tornado': {
      const color = (up: boolean) => o.series[0].data.find((d: any) => d.value[0] >= 0 === up)?.itemStyle.color;
      return [
        { nombre: 'Lo sube', color: color(true), forma: 'barra' as const },
        { nombre: 'Lo baja', color: color(false), forma: 'barra' as const },
      ].filter((m) => m.color);
    }
    case 'BoxPlot':
      return [
        { nombre: 'La mitad de las filas', color: isDark ? '#7dbb86' : palette.violet, forma: 'barra', tenue: true },
        ...(has('Atipicos') ? [{ nombre: 'Muy lejos del resto', color: palette.red, forma: 'punto' as const }] : []),
      ];
    case 'Scatter':
      return [
        { nombre: 'Cada fila', color: palette.violet, forma: 'punto' },
        ...(has('Tendencia') ? [{ nombre: 'Tendencia', color: palette.text, forma: 'linea' as const }] : []),
      ];
    case 'LineChart':
      return [{ nombre: measure, color: seriesColors[0], forma: 'linea' }];
    default:
      return [{ nombre: measure, color: palette.violet, forma: 'barra' }];
  }
};

/**
 * La leyenda de los gráficos que no arman la suya. Cada muestra es una serie vacía: así puede ser un trazo, una
 * franja o la barra destacada, que ECharts no sabe mostrar por separado.
 */
export function leyenda(o: any, ctx: ChartBuildContext) {
  if (o.legend || !Array.isArray(o.series) || ['Donut', 'Radar', 'CorrelationHeatmap'].includes(ctx.payload.layoutDirectives.chartType)) return;
  const items = muestras(o, ctx);
  // Un nombre propio, para no juntarse con la serie de verdad.
  const id = (m: Muestra) => `${m.nombre}\u200b`;
  o.series.push(...items.map((m) => ({ name: id(m), type: 'scatter', data: [], silent: true, itemStyle: { color: m.color } })));
  o.legend = {
    show: true,
    bottom: 4,
    left: 'center',
    selectedMode: false,
    // En un renglón también en un gráfico angosto: en dos, pisa las fechas.
    itemGap: 10,
    itemWidth: 16,
    itemHeight: 10,
    data: items.map((m) => ({ name: id(m), icon: ICONO[m.forma], itemStyle: { color: m.color, opacity: m.tenue ? 0.3 : 1, borderWidth: 0 } })),
    textStyle: { fontWeight: 700, fontSize: 11, color: ctx.palette.text },
  };
  // Lugar para la leyenda debajo del nombre del eje.
  if (o.grid) o.grid.bottom = Math.max(50, (Number(o.grid.bottom) || 0));
}
