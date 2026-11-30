'use client';

import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { ForecastMetricsSchema } from '@/types/analysis';
import { pct } from '../../../components/charts/plainText';

interface ForecastMetricsBarProps {
  metrics: ForecastMetricsSchema;
}

const num = (v: any): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const loc = (v: number, d = 2) => v.toLocaleString('es-AR', { maximumFractionDigits: d });
/** Una cifra de plata o cantidad redondeada para leerla de un vistazo: 1.006.575,05 → «1 M», 45.210 → «45,2 mil». */
const short = (v: number) => {
  const a = Math.abs(v);
  const f = (x: number, unit: string) => `${loc(x, 1)} ${unit}`;
  if (a >= 1e9) return f(v / 1e9, 'mil M');
  if (a >= 1e6) return f(v / 1e6, 'M');
  if (a >= 1e4) return f(v / 1e3, 'mil');
  return loc(v, a >= 100 ? 0 : 1);
};

/**
 * How far to trust the forecast, in the engine's own measures. Each cell appears only when the
 * engine reported that figure: nothing here is a default.
 */
export const ForecastMetricsBar: React.FC<ForecastMetricsBarProps> = ({ metrics }) => {
  if (!metrics || metrics.error) return null;
  const m: any = metrics;

  // Una sola cifra de confianza, la misma que el resumen («Error de predicción»): cuánto se equivocó.
  const mape = num(m.mape) ?? (num(m.precisionPct) != null ? Math.max(0, 100 - num(m.precisionPct)!) : null);
  const mae = num(m.mae), rmse = num(m.rmse), r2 = num(m.r2);
  const trend = num(m.tendenciaPct);
  const last = num(m.ultimoValorReal), end = num(m.valorFinalForecast);
  const periods = num(m.periodos);

  const cells: { label: string; value: string; sub?: string; title: string; tag?: string; icon?: React.ReactNode }[] = [];
  if (mape != null) {
    cells.push({
      label: 'Error de predicción',
      value: `${pct(mape)} %`,
      sub: 'En promedio, sobre lo que le escondimos de tus datos',
      title: `Cuánto se desvió la estimación del valor real cuando se la probó con tus propios datos (MAPE ${loc(mape)} %)`,
      tag: mape <= 15 ? 'Confiable' : mape <= 30 ? 'Aceptable' : 'Tomala con cuidado',
    });
  }
  if (mae != null) {
    cells.push({
      label: 'Margen típico',
      value: `± ${short(mae)}`,
      sub: 'Lo que suele errarle, para arriba o para abajo',
      title: ['En promedio, cuánto se aleja la estimación del valor real', `MAE ± ${loc(mae)}`, rmse != null && `RMSE ± ${loc(rmse)}`, r2 != null && `R² ${loc(r2, 3)}`].filter(Boolean).join(' · '),
    });
  }
  if (trend != null) {
    cells.push({
      label: 'Tendencia estimada',
      value: `${trend > 0 ? '+' : ''}${loc(trend, 1)} %`,
      sub: last != null && end != null ? `De ${short(last)} a ${short(end)}` : undefined,
      title: 'Cuánto cambia la estimación entre el último dato real y el final del período proyectado',
      icon: trend > 0.5 ? <TrendingUp className="w-4 h-4" /> : trend < -0.5 ? <TrendingDown className="w-4 h-4" /> : <Minus className="w-4 h-4" />,
    });
  }
  if (periods != null) {
    cells.push({
      label: 'Horizonte',
      value: `${periods} ${m.frecuencia === 'Semanal' ? 'semanas' : 'días'}`,
      sub: m.validacion === 'Fuera de muestra' ? 'Probada con datos que se le escondieron' : m.validacion || undefined,
      title: ['Hasta dónde llega la estimación', m.motor && `Método: ${m.motor}`, m.validacion].filter(Boolean).join(' · '),
    });
  }
  if (!cells.length) return null;

  return (
    <div className="mt-6">
      <h4 className="mb-3 text-base font-extrabold tracking-[-0.015em] text-zinc-950 dark:text-white">Qué tan confiable es</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {cells.map((c) => (
          <div key={c.label} title={c.title} className="rounded-mio-sm bg-[rgb(var(--pal-well))] dark:bg-white/[0.06] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-600 dark:text-zinc-300">{c.label}</span>
              {c.tag && <span className="rounded-mio-sm bg-white px-2 py-0.5 text-xs font-bold text-zinc-900 dark:bg-pal-night dark:text-white">{c.tag}</span>}
              {c.icon && <span className="text-zinc-600 dark:text-zinc-300">{c.icon}</span>}
            </div>
            <div className="mt-2 text-2xl font-extrabold tracking-[-0.03em] tabular-nums text-zinc-950 dark:text-white">{c.value}</div>
            {c.sub && <p className="mt-1 text-xs leading-snug text-zinc-600 dark:text-zinc-400">{c.sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
};
