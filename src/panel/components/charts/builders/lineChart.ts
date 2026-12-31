import { ChartBuildContext } from '../types';
import { ceilNice, floorNice, fmtNum } from '../helpers';

export function buildLineChart(baseOptions: any, ctx: ChartBuildContext): boolean {
  const { dataset, payload, palette, seriesColors } = ctx;
  const { layoutDirectives } = payload;

  // ── Data viz guard: line charts imply continuity over an ordered/time axis.
  // If x-axis is not time or the source has no valid date-like strings, fall through to default.
  const xDimCheck = dataset.dimensions[0];
  const isTimeAxis = layoutDirectives.xAxisType === 'time' ||
    (dataset.source.length > 0 && /^\d{4}-\d{2}/.test(String(dataset.source[0]?.[xDimCheck] ?? '')));
  if (!isTimeAxis) return false; // fallback to vertical bar

  const xDim = dataset.dimensions[0];
  const yDims = dataset.dimensions.slice(1);
  const sourceRows = dataset?.source || [];

  const validValues = sourceRows.flatMap((row: any) =>
    yDims.map((dim: string) => {
      const val = row[dim];
      return typeof val === 'number' && !isNaN(val) ? val : null;
    }).filter((v: any): v is number => v !== null)
  );

  if (validValues.length > 0) {
    const minVal = Math.min(...validValues);
    const maxVal = Math.max(...validValues);
    const range = maxVal - minVal;
    const meanVal = validValues.reduce((a: number, b: number) => a + b, 0) / validValues.length;
    const isTightRange = meanVal > 0 && (range / meanVal) < 0.25;

    if (isTightRange) {
      const pad = Math.max(range * 2.5, meanVal * 0.18);
      baseOptions.yAxis = {
        ...baseOptions.yAxis,
        min: (val: any) => Math.max(0, floorNice(val.min - pad, val.max - val.min + 2 * pad)),
        max: (val: any) => ceilNice(val.max + pad, val.max - val.min + 2 * pad),
        scale: true,
      };
    } else {
      const pad = Math.max(range * 0.12, 1);
      baseOptions.yAxis = {
        ...baseOptions.yAxis,
        min: (val: any) => Math.max(minVal >= 0 ? 0 : -Infinity, floorNice(val.min - pad, val.max - val.min + 2 * pad)),
        max: (val: any) => ceilNice(val.max + pad, val.max - val.min + 2 * pad),
        scale: true,
      };
    }
  }

  // Bigger margins — keeps axis labels from clipping and the chart more stable
  baseOptions.grid = { containLabel: true, left: 32, right: 40, top: 32, bottom: 52 };
  // Plain wheel scrolls the page; zooming the chart needs Ctrl/Cmd, so charts never trap the scroll.
  baseOptions.dataZoom = [{ type: 'inside', filterMode: 'none', zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false, preventDefaultMouseMove: false }];
  baseOptions.tooltip = {
    trigger: 'axis',
    axisPointer: { type: 'line', lineStyle: { color: palette.violet, width: 1.5, type: 'dashed' } },
    confine: true,
    backgroundColor: palette.tooltipBg,
    borderColor: palette.border,
    borderWidth: 2,
    textStyle: { color: palette.tooltipText, fontWeight: 'bold', fontSize: 12 },
    formatter: (params: any[]) => {
      if (!params?.length) return '';
      const dateStr = (params[0].data?.[xDim]) || params[0].axisValueLabel || params[0].name || '';
      const formatted = (() => {
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) return d.toLocaleDateString('es-AR', { year: 'numeric', month: 'short', day: '2-digit' });
        return dateStr;
      })();
      let html = `<div style="font-weight:700;margin-bottom:5px;padding-bottom:2px;color:${palette.tooltipText};">${formatted}</div>`;
      params.forEach((param: any) => {
        const r = param.data;
        const yCol = param.seriesName || yDims[0];
        const val = r ? (r[yCol] ?? param.value) : param.value;
        if (val != null) {
          const color = param.color || palette.violet;
          html += `<div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:3px;color:${palette.tooltipText};">
            <span><span style="display:inline-block;width:8px;height:8px;background:${color};margin-right:6px;border-radius:1px;"></span>${yCol}:</span>
            <b>${fmtNum(val, 2)}</b>
          </div>`;
        }
      });
      return html;
    },
  };

  // Contra un borde, la etiqueta del pico o del mínimo se corre hacia adentro: centrada pisa los números del eje.
  const first = yDims[0];
  const edge = (pick: (a: number, b: number) => boolean): 'left' | 'center' | 'right' => {
    let at = -1;
    sourceRows.forEach((row: any, i: number) => {
      if (typeof row[first] === 'number' && (at < 0 || pick(row[first], sourceRows[at][first]))) at = i;
    });
    const share = at / Math.max(1, sourceRows.length - 1);
    return share < 0.12 ? 'left' : share > 0.9 ? 'right' : 'center';
  };

  // El pico y el mínimo se marcan con una sola línea: con varias, la etiqueta de una pisa a las otras.
  const marked = yDims.length <= 1 && sourceRows.length >= 6;
  // El mínimo queda cerca del piso y su etiqueta, sobre el eje: se bajan las fechas para que no se pisen.
  if (marked) baseOptions.xAxis = { ...baseOptions.xAxis, axisLabel: { ...baseOptions.xAxis?.axisLabel, margin: 22 } };

  baseOptions.series = (yDims.length > 0 ? yDims : [dataset.dimensions[1]]).map((yCol: string, idx: number) => ({
    name: yCol,
    type: 'line',
    encode: { x: xDim, y: yCol },
    itemStyle: { color: seriesColors[idx % seriesColors.length] },
    lineStyle: { width: 2.5, color: seriesColors[idx % seriesColors.length] },
    areaStyle: {
      color: {
        type: 'linear',
        x: 0, y: 0, x2: 0, y2: 1,
        colorStops: [
          { offset: 0, color: idx === 0 ? (ctx.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.09)') : `${palette.violet}17` },
          { offset: 1, color: 'rgba(24,24,27,0.00)' },
        ],
      },
    },
    // Show symbols on all points up to 150; beyond that only on hover
    // La historia de la serie, en el gráfico mismo: el pico y el piso de la primera línea, con su valor.
    ...(marked ? {
      markPoint: {
        symbol: 'circle',
        symbolSize: 11,
        itemStyle: { color: palette.violet, borderColor: ctx.isDark ? '#161c16' : '#ffffff', borderWidth: 2.5 },
        label: {
          show: true,
          position: 'top',
          distance: 8,
          fontWeight: 800,
          fontSize: 12,
          color: palette.text,
          formatter: (p: any) => `${p.name === 'min' ? 'Mínimo' : 'Pico'} · ${fmtNum(p.value, 1)}`,
        },
        data: [
          { type: 'max', name: 'max', label: { align: edge((a, b) => a > b) } },
          { type: 'min', name: 'min', label: { position: 'bottom', align: edge((a, b) => a < b) } },
        ],
      },
    } : {}),
    showSymbol: sourceRows.length <= 150,
    symbolSize: sourceRows.length > 80 ? 4 : 6,
    smooth: sourceRows.length > 30 ? 0.1 : 0.22,
    connectNulls: !layoutDirectives.hasTimeGaps,
  }));

  if (yDims.length > 1) {
    baseOptions.legend = {
      show: true,
      bottom: 6,
      left: 'center',
      itemGap: 16,
      textStyle: { fontWeight: 700, fontSize: 12, color: palette.text },
    };
  }

  return true;
}
