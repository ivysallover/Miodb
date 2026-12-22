'use client';

import React, { useState } from 'react';
import { pretty, tidy } from '../../../components/charts/plainText';
import dynamic from 'next/dynamic';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ChartSchema, AnomalyMetricsSchema } from '@panel/types/analysis';
import ChartErrorBoundary from '@panel/components/ChartErrorBoundary';
import { ChartLegendExplainer } from '@panel/components/ChartLegendExplainer';
import { AnomalyTableInspector } from './AnomalyTableInspector';
import { Block } from '../../../../components/dashboard/blocks';
import { HEADING, soft } from '../../../../components/escritorio/ui';

const DynamicChartRenderer = dynamic(() => import('@panel/components/DynamicChartRenderer'), { ssr: false });

interface AnomaliesSectionProps {
  chartData?: ChartSchema;
  metrics?: AnomalyMetricsSchema;
  filename: string;
  isDark?: boolean;
}

export const AnomaliesSection: React.FC<AnomaliesSectionProps> = ({
  chartData,
  metrics,
  filename,
  isDark = false,
}) => {
  const [showTable, setShowTable] = useState<boolean>(true);

  if (!chartData) return null;

  const sourceItems: any[] = chartData?.dataset?.source ?? [];
  const plottedAnomalies = sourceItems.filter((s: any) => s._anomaly === -1 || s._is_anomaly === true || s.is_anomaly === true);
  const plottedNormals = sourceItems.filter((s: any) => s._anomaly === 1 || s._is_anomaly === false || s.is_anomaly === false);

  const rawAnomalyRecords = metrics?.anomalyRecords ?? metrics?.anomaly_records ?? [];
  const rawSampleRecords = metrics?.sampleRecords ?? metrics?.sample_records ?? [];

  // Guarantee table sync: derive records directly from chart dataset if backend metrics records are empty
  const anomalyRecords = rawAnomalyRecords.length > 0
    ? rawAnomalyRecords
    : plottedAnomalies.map((s: any) => ({ ...s, _is_anomaly: true }));

  const sampleRecords = rawSampleRecords.length > 0
    ? rawSampleRecords
    : (plottedNormals.length > 0 ? plottedNormals.slice(0, 100).map((s: any) => ({ ...s, _is_anomaly: false })) : []);

  // Las filas distintas que se salen (lo que dice el motor): la misma cifra que el resumen de arriba.
  const count = metrics?.nAnomalias ?? metrics?.n_anomalias ?? (anomalyRecords.length || plottedAnomalies.length);
  const totalRows = sourceItems.length > 0 ? sourceItems.length : (anomalyRecords.length + sampleRecords.length) || 1;
  const pct = metrics?.pctAnomalias ?? metrics?.pct_anomalias ?? (totalRows > 0 ? Math.round((count / totalRows) * 1000) / 10 : 0);

  const returns = metrics?.devoluciones;
  const rawColumns = metrics?.tableColumns ?? metrics?.table_columns ?? [];
  const tableColumns = rawColumns.length > 0
    ? rawColumns
    : (anomalyRecords.length > 0 ? Object.keys(anomalyRecords[0]).filter((c) => !c.startsWith('_')) : []);
  const columnRoles = metrics?.columnRoles ?? metrics?.column_roles ?? {};

  // The chart places each record along its first dimension (usually a date). When every record
  // shares the same value there, it collapses into one vertical line that says nothing: the
  // table below is the honest view.
  const xDim = chartData?.dataset?.dimensions?.[0];
  const plottable = !!xDim && new Set(sourceItems.slice(0, 400).map((r: any) => String(r[xDim]))).size >= 3;
  const subtitle = plottable
    ? tidy(chartData.metadata?.insightSubtitle || 'Los registros que más se alejan del resto')
    : 'Los registros que más se alejan del resto. Revisalos uno por uno en la tabla.';

  return (
    <Block span={12} tone="paper" isDark={isDark} className="w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h3 className={HEADING}>Lo que se sale de lo normal</h3>
          <p className={`mt-1.5 max-w-2xl text-sm leading-relaxed ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>
            {subtitle}
          </p>
          {returns && returns.filas > 0 && (
            <p className={`mt-1.5 max-w-2xl text-sm leading-relaxed ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>
              Aparte hay {returns.filas === 1 ? 'una devolución' : `${returns.filas.toLocaleString('es-AR')} devoluciones`} por {returns.suma.toLocaleString('es-AR', { maximumFractionDigits: 0 })}, ya {returns.filas === 1 ? 'restada' : 'restadas'} de «{pretty(returns.columna)}». No son errores.
            </p>
          )}
        </div>

        {count > 0 && (
          <span className={`inline-flex min-h-[44px] items-center gap-1.5 self-start rounded-mio-sm px-4 text-sm font-bold text-white sm:self-auto ${isDark ? 'bg-black' : 'bg-pal-ink'}`}>
            <strong className="text-pal-lime tabular-nums">{count.toLocaleString('es-AR')}</strong> {count === 1 ? 'fila' : 'filas'} · {String(pct).replace('.', ',')} %
          </span>
        )}
      </div>

      {plottable && (
        <>
          <div className="relative w-full h-[420px]">
            <ChartErrorBoundary>
              <DynamicChartRenderer
                key={`anom-${filename}`}
                payload={chartData}
                height={420}
              />
            </ChartErrorBoundary>
          </div>

          <ChartLegendExplainer
            whatItDoes="Marca los registros que se salen de lo que es normal en tu planilla."
            whatItShows="Los puntos violetas son los registros habituales. Los rojos son los que se alejan: un pico, una caída o un posible error de carga."
            actionHint="Mirá cuándo aparecen los puntos rojos: puede ser algo extraordinario que conviene repetir o un error que conviene corregir."
            collapsible={true}
            defaultOpen={false}
          />
        </>
      )}

      {/* Explorador de Tabla de Datos y Anomalías */}
      <div className={plottable ? 'mt-8' : ''}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-extrabold tracking-[-0.015em]">Las filas, una por una</h4>
            <p className={`text-sm ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>
              Filtrá, buscá y mirá por qué MIO marcó cada fila
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowTable(!showTable)}
            aria-expanded={showTable}
            className={`${soft(isDark)} self-start sm:self-auto`}
          >
            {showTable ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
            {showTable ? 'Ocultar la tabla' : `Ver la tabla (${anomalyRecords.length + sampleRecords.length})`}
          </button>
        </div>

        {showTable && (
          <AnomalyTableInspector
            anomalyRecords={anomalyRecords}
            sampleRecords={sampleRecords}
            tableColumns={tableColumns}
            columnRoles={columnRoles}
            filename={filename}
            total={count}
            isDark={isDark}
          />
        )}
      </div>
    </Block>
  );
};
