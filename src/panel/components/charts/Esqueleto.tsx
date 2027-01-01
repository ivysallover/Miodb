import React from 'react';

const BARS = [92, 76, 63, 49, 36, 24];
const COLUMNS = [46, 70, 58, 88, 64, 78];
const DOTS = [[18, 70], [26, 54], [33, 62], [41, 45], [48, 52], [55, 36], [63, 42], [70, 27], [79, 33], [37, 76], [60, 58], [86, 18]];
const LINE = 'M0,74 C10,68 14,48 24,52 S40,70 50,50 S66,22 76,34 S92,30 100,14';
const CELLS = Array.from({ length: 30 }, (_, i) => i);
const tint = 'bg-zinc-950/[0.08] dark:bg-white/10';

const round = (shape: React.ReactNode) => <svg viewBox="0 0 100 100" className="mx-auto h-full max-w-full" fill="none">{shape}</svg>;

/** La forma de cada tipo de gráfico; el resto son barras acostadas, el más común. */
const SHAPES: Record<string, () => React.ReactNode> = {
  LineChart: () => (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full" fill="none">
      <path d={`${LINE} V100 H0 Z`} fill="currentColor" opacity="0.45" />
      <path d={LINE} stroke="currentColor" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  ),
  Donut: () => round(<circle cx="50" cy="50" r="32" stroke="currentColor" strokeWidth="15" />),
  Radar: () => round([40, 26, 12].map((r) => <polygon key={r} points={[0, 1, 2, 3, 4, 5].map((k) => `${50 + r * Math.sin((k * Math.PI) / 3)},${50 - r * Math.cos((k * Math.PI) / 3)}`).join(' ')} stroke="currentColor" strokeWidth="2" />)),
  Scatter: () => round(DOTS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.6" fill="currentColor" />)),
  CorrelationHeatmap: () => <div className="grid h-full grid-cols-6 grid-rows-5 gap-1.5">{CELLS.map((i) => <span key={i} className={`rounded-[6px] ${tint}`} />)}</div>,
  BoxPlot: () => <div className="flex h-full items-end justify-around gap-4">{COLUMNS.map((h) => <span key={h} className={`w-full max-w-14 rounded-mio-sm ${tint}`} style={{ height: `${h}%` }} />)}</div>,
};
SHAPES.FanChart = SHAPES.LineChart;

const bars = () => (
  <div className="flex h-full flex-col justify-around">
    {BARS.map((w) => (
      <div key={w} className="flex h-[9%] items-center gap-4">
        <span className={`h-2 w-[14%] shrink-0 rounded-[4px] ${tint}`} />
        <span className="h-full flex-1"><span className={`block h-full rounded-[6px] ${tint}`} style={{ width: `${w}%` }} /></span>
      </div>
    ))}
  </div>
);

/** Mientras un gráfico se arma, su forma en gris: se sabe qué viene y nada se corre de lugar cuando llega. */
export const Esqueleto: React.FC<{ tipo?: string }> = ({ tipo = '' }) => (
  <div aria-hidden className="mio-hueso h-full w-full p-[4%] text-zinc-950/10 dark:text-white/[0.13]">{(SHAPES[tipo] ?? bars)()}</div>
);
