import { ChartBuildContext } from '../types';
import { ceilNice, floorNice, fmtNum } from '../helpers';
import { pretty } from '../plainText';

const ODD = 'Valor raro';

/**
 * El tramo del eje de los valores raros. Entre los percentiles 2 y 98 están los normales; si algún valor queda
 * lejos de ese tramo (más de dos veces su ancho), el eje se corta un poco más allá y ese valor se dibuja en el
 * borde. Sin esto unos pocos gigantes aplastan al resto contra el cero. `null`: el eje entero ya se lee bien.
 */
export function clipRange(ys: number[]): { min: number; max: number } | null {
  if (ys.length < 10) return null;
  const s = [...ys].sort((a, b) => a - b);
  const q = (p: number) => s[Math.round(p * (s.length - 1))];
  const [lo, hi] = [q(0.02), q(0.98)];
  const span = hi - lo || Math.abs(hi) || 1;
  const [high, low] = [s[s.length - 1] > hi + 2 * span, s[0] < lo - 2 * span];
  if (!high && !low) return null;
  const pad = span * 0.25;
  const axis = span + 2 * pad;
  return {
    min: floorNice(low ? lo - pad : s[0], axis),
    max: ceilNice(high ? hi + pad : s[s.length - 1], axis),
  };
}

export function buildScatter(baseOptions: any, ctx: ChartBuildContext) {
  const { dataset, payload, palette } = ctx;
  const { layoutDirectives } = payload;

  if (dataset.dimensions.includes('_segment')) {
    const segments = Array.from(new Set(dataset.source.map((s: any) => s._segment)));
    const segColors = [palette.violet, palette.teal, palette.amber, palette.emerald, palette.purple, palette.black];
    baseOptions.dataset = undefined;
    baseOptions.tooltip = {
      trigger: 'item',
      backgroundColor: '#fff',
      borderColor: palette.black,
      borderWidth: 2,
      textStyle: { color: palette.black, fontWeight: 'bold', fontSize: 12 },
      formatter: (params: any) => {
        const pt = params.data || [];
        return `<div style="font-weight:900;margin-bottom:3px;">${params.seriesName}</div>
          <div>PC1: <b>${typeof pt[0] === 'number' ? pt[0].toFixed(3) : pt[0]}</b></div>
          <div>PC2: <b>${typeof pt[1] === 'number' ? pt[1].toFixed(3) : pt[1]}</b></div>`;
      },
    };
    baseOptions.series = segments.map((seg, idx) => ({
      name: String(seg),
      type: 'scatter',
      data: dataset.source.filter((s: any) => s._segment === seg).map((s: any) => [
        s._pca1 != null ? s._pca1 : s[dataset.dimensions[0]],
        s._pca2 != null ? s._pca2 : s[dataset.dimensions[1]],
      ]),
      symbolSize: 8,
      itemStyle: {
        color: segColors[idx % segColors.length],
        borderColor: palette.black,
        borderWidth: 1.5,
        opacity: 0.82,
      },
      emphasis: {
        scale: 1.6,
        itemStyle: {
          opacity: 1,
        },
      },
    }));
    baseOptions.legend = { show: true, bottom: 4, left: 'center', textStyle: { fontWeight: 700, fontSize: 12, color: palette.text } };

  } else if (dataset.dimensions.includes('_anomaly')) {
    const xDim = dataset.dimensions[0];
    const yDim = dataset.dimensions[1];
    const isTimeAxis = layoutDirectives.xAxisType === 'time';
    const range = clipRange(dataset.source.map((s: any) => Number(s[yDim])).filter(Number.isFinite));
    // Un punto: [x, dónde se dibuja, su valor]. Uno fuera de escala va al borde, como flecha con su cifra.
    const point = (s: any) => {
      const y = Number(s[yDim]);
      const out = range && Number.isFinite(y) ? (y > range.max ? 'top' : y < range.min ? 'bottom' : null) : null;
      if (!range || !out) return [s[xDim], s[yDim], s[yDim]];
      return {
        value: [s[xDim], out === 'top' ? range.max : range.min, y],
        symbol: 'triangle',
        symbolSize: 13,
        symbolRotate: out === 'top' ? 0 : 180,
        label: { show: true, position: out, formatter: () => fmtNum(y), color: palette.text, fontSize: 11, fontWeight: 700 },
      };
    };
    baseOptions.dataset = undefined;
    if (range) Object.assign(baseOptions.yAxis, { min: range.min, max: range.max, scale: false });
    // Plain wheel scrolls the page; zooming the chart needs Ctrl/Cmd, so charts never trap the scroll.
    baseOptions.dataZoom = [{ type: 'inside', filterMode: 'none', zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false, preventDefaultMouseMove: false }];
    baseOptions.tooltip = {
      trigger: 'item',
      backgroundColor: palette.tooltipBg,
      borderColor: palette.border,
      borderWidth: 2,
      textStyle: { color: palette.tooltipText, fontWeight: 'bold', fontSize: 12 },
      formatter: (params: any) => {
        const pt = Array.isArray(params.data) ? params.data : params.data?.value || [];
        const xVal = pt[0];
        const yVal = pt[2];
        const isAnom = params.seriesName === ODD;
        const dotColor = isAnom ? palette.red : palette.violet;
        let dateDisplay = String(xVal ?? '');
        if (isTimeAxis && xVal) {
          const d = new Date(xVal);
          if (!isNaN(d.getTime())) dateDisplay = d.toLocaleString('es-AR', { year: 'numeric', month: 'short', day: '2-digit' });
        }
        const offScale = pt[1] !== pt[2] ? `<div style="margin-top:4px;font-weight:600;font-size:11px;color:${palette.tooltipText};opacity:.75;">Fuera de escala: se dibuja en el borde</div>` : '';
        return `<div style="font-weight:700;margin-bottom:5px;padding-bottom:2px;color:${palette.tooltipText};">${dateDisplay}</div>
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${dotColor};"></span>
            <span style="font-weight:bold;color:${dotColor};font-size:11px;">${isAnom ? ODD : 'Normal'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:14px;color:${palette.tooltipText};"><span>${pretty(yDim)}:</span><b>${typeof yVal === 'number' ? fmtNum(yVal, 2) : yVal}</b></div>${offScale}`;
      },
    };
    baseOptions.legend = { show: true, bottom: 6, left: 'center', itemGap: 20, data: ['Normal', ODD], textStyle: { fontWeight: 700, fontSize: 12, color: palette.text } };
    baseOptions.series = [
      {
        name: 'Normal', type: 'scatter',
        data: dataset.source.filter((s: any) => s._anomaly === 1).map(point),
        symbolSize: 6,
        itemStyle: { color: palette.violet, opacity: 0.45, borderColor: palette.violet, borderWidth: 1 },
        labelLayout: { hideOverlap: true },
        emphasis: {
          scale: 1.6,
          itemStyle: {
            color: palette.violet,
          },
        },
      },
      {
        name: ODD, type: 'scatter',
        data: dataset.source.filter((s: any) => s._anomaly === -1).map(point),
        symbolSize: 12,
        itemStyle: { color: palette.red, borderColor: ctx.isDark ? '#ffffff' : palette.black, borderWidth: 2 },
        labelLayout: { hideOverlap: true },
        emphasis: {
          scale: 1.5,
          itemStyle: {
            color: '#ff3b30',
          },
        },
        z: 10,
      },
    ];

  } else {
    const xDim = dataset.dimensions[0];
    const yDim = dataset.dimensions[1];
    const trend = (layoutDirectives as any)?.trendline;
    baseOptions.dataset = undefined;
    baseOptions.tooltip = {
      trigger: 'item',
      backgroundColor: palette.tooltipBg,
      borderColor: palette.border,
      borderWidth: 2,
      textStyle: { color: palette.tooltipText, fontWeight: 'bold', fontSize: 12 },
      formatter: (params: any) => {
        if (params.seriesType === 'line') return `<b style="color:${palette.tooltipText};">Linea de tendencia</b>`;
        const pt = params.data || [];
        return `<div style="font-weight:bold;margin-bottom:3px;color:${palette.tooltipText};">${pretty(xDim)}: ${typeof pt[0] === 'number' ? fmtNum(pt[0], 2) : pt[0]}</div>
          <div style="color:${palette.tooltipText};">${pretty(yDim)}: <b>${typeof pt[1] === 'number' ? fmtNum(pt[1], 2) : pt[1]}</b></div>`;
      },
    };
    const seriesList: any[] = [{
      name: 'Observaciones', type: 'scatter',
      data: dataset.source.map((row: any) => [row[xDim], row[yDim]]),
      symbolSize: 7,
      itemStyle: { color: palette.violet, opacity: 0.6, borderColor: palette.violet, borderWidth: 1.5 },
      emphasis: {
        scale: 1.8,
        itemStyle: {
          color: palette.violet,
        },
      },
    }];
    if (trend?.min_x != null && trend?.max_x != null) {
      const y1 = trend.slope * trend.min_x + trend.intercept;
      const y2 = trend.slope * trend.max_x + trend.intercept;
      seriesList.push({
        name: 'Tendencia', type: 'line',
        data: [[trend.min_x, Number(y1.toFixed(3))], [trend.max_x, Number(y2.toFixed(3))]],
        showSymbol: false,
        lineStyle: { color: palette.text, width: 3, type: 'solid' },
        z: 20,
      });
    }
    baseOptions.series = seriesList;
  }
}
