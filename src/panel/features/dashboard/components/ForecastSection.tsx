'use client';

import React, { useState, useMemo } from 'react';
import { tidy } from '../../../components/charts/plainText';
import dynamic from 'next/dynamic';
import { ChartSchema, ForecastMetricsSchema } from '@panel/types/analysis';
import ChartErrorBoundary from '@panel/components/ChartErrorBoundary';
import { ForecastTimeRangeFilter, ForecastTimeRange } from './ForecastTimeRangeFilter';
import { ForecastMetricsBar } from './ForecastMetricsBar';
import { ChartLegendExplainer } from '@panel/components/ChartLegendExplainer';
import { Block } from '../../../../components/dashboard/blocks';
import { HEADING } from '../../../../components/escritorio/ui';

const DynamicChartRenderer = dynamic(() => import('@panel/components/DynamicChartRenderer'), { ssr: false });

interface ForecastSectionProps {
  chartData?: ChartSchema;
  metrics?: ForecastMetricsSchema;
  filename: string;
  isDark?: boolean;
  /** Para el índice. */
  id?: string;
}

export const ForecastSection: React.FC<ForecastSectionProps> = ({
  chartData,
  metrics,
  filename,
  isDark = false,
  id,
}) => {
  const [timeRange, setTimeRange] = useState<ForecastTimeRange>('ALL');

  const sourceRows = chartData?.dataset?.source || [];
  const hasMultipleRanges = sourceRows.length > 25;

  const precision = metrics?.precisionPct ?? (metrics?.mape != null ? Math.max(0, 100 - metrics.mape) : 95.0);
  const confidence = metrics?.confianza ?? (precision >= 85 ? 'Alta' : precision >= 70 ? 'Media' : 'Precaución');

  const filteredPayload = useMemo(() => {
    if (!chartData || timeRange === 'ALL' || !hasMultipleRanges) return chartData;
    const source = chartData.dataset?.source || [];

    const firstForecastIdx = source.findIndex((r: any) => r.forecast != null);
    const splitIdx = firstForecastIdx >= 0 ? firstForecastIdx : source.length;
    const splitDateStr = source[Math.max(0, splitIdx - 1)]?.date;
    if (!splitDateStr) return chartData;

    const endDate = new Date(splitDateStr).getTime();
    const daysMap: Record<string, number> = { '3M': 92, '6M': 183, '1Y': 365 };
    const cutoffMs = endDate - (daysMap[timeRange] || 365) * 24 * 60 * 60 * 1000;

    const filtered = source.filter((r: any, idx: number) => {
      if (idx >= splitIdx) return true;
      const t = new Date(r.date).getTime();
      return t >= cutoffMs;
    });

    return {
      ...chartData,
      dataset: {
        ...chartData.dataset,
        source: filtered,
      },
    };
  }, [chartData, timeRange, hasMultipleRanges]);

  if (!chartData) return null;

  return (
    <Block id={id} span={12} tone="paper" isDark={isDark} className="scroll-mt-36">
      {/* Qué es, cada cuánto y qué tan confiable (sin íconos ni píldoras: el título habla) */}
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h3 className={HEADING}>Lo que viene</h3>
          <p className={`mt-1.5 max-w-2xl text-sm leading-relaxed ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>
            {tidy(chartData.metadata?.insightSubtitle || 'La estimación, con el rango donde es razonable que caiga')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {hasMultipleRanges && (
            <ForecastTimeRangeFilter value={timeRange} onChange={setTimeRange} isDark={isDark} />
          )}
          {metrics?.frecuencia && (
            <span className={`inline-flex min-h-[52px] items-center rounded-mio-sm px-4 text-sm font-bold ${isDark ? 'bg-pal-night text-white' : 'bg-pal-soft text-zinc-950'}`}>
              {metrics.frecuencia.charAt(0).toUpperCase() + metrics.frecuencia.slice(1).toLowerCase()}
            </span>
          )}
          {metrics?.confianza && (
            <span className={`inline-flex min-h-[52px] items-center rounded-mio-sm px-4 text-sm font-bold ${isDark ? 'bg-white/[0.08] text-white' : 'bg-[rgb(var(--pal-well))] text-zinc-950'}`}>
              Confianza {String(confidence).toLowerCase()}
            </span>
          )}
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="relative w-full" style={{ height: 'var(--mio-alto)' }}>
        <ChartErrorBoundary>
          <DynamicChartRenderer
            key={`forecast-${filename}-${timeRange}`}
            payload={filteredPayload!}
            height="fill"
          />
        </ChartErrorBoundary>
      </div>

      {/* Modular Prediction Metrics Bar */}
      {metrics && <ForecastMetricsBar metrics={metrics} isDark={isDark} />}

      <ChartLegendExplainer
        whatItDoes="Proyecta hacia adelante cómo evolucionará tu métrica en los próximos meses basándose en lo ocurrido en el pasado."
        whatItShows="La línea continua muestra los datos reales que ya ocurrieron. La curva de color es la proyección más probable, y la franja sombreada indica el rango esperado (escenarios optimista y pesimista)."
        actionHint="Usá esta proyección para planificar tus presupuestos, compras o metas comerciales con anticipación y sin sorpresas."
        collapsible={true}
        defaultOpen={false}
      />
    </Block>
  );
};
