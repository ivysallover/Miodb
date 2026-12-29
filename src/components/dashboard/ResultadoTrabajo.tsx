import React, { useMemo } from 'react';
import {
  ExploratoryCharts,
  ForecastSection,
  SegmentationSection,
  AnomaliesSection,
  FeatureImportanceSection,
} from '@panel/features/dashboard/components';
import DatasetJoinPanel from '@panel/components/DatasetJoinPanel';
import { CompetitionBlock } from './Competition';
import { SectionIndex, type IndexItem } from './SectionIndex';
import { Block } from './blocks';
import { HEADING } from '../escritorio/ui';
import { NO_DATES_REASON, buildModel, inValueOrder, pct as fmtPct, tidy } from './insights';

/**
 * "Trabajo": the same analysis as "Presentación", with every chart and metric in sight: the framing
 * numbers, the written summary, then each section (charts, forecast, groups, odd values, what weighs
 * most). The web dashboard and the desktop app show it; `extraIndex` adds the host's own sections to
 * the index (the web's chat).
 */
export const ResultadoTrabajo: React.FC<{ result: any; isDark: boolean; filename: string; extraIndex?: IndexItem[]; indexTop?: string }> = ({ result, isDark, filename, extraIndex = [], indexTop }) => {
  const model = useMemo(() => buildModel(result), [result]);
  const nRows = result?.profile?.n_rows ?? result?.profile?.nRows ?? 0;
  const nCols = result?.profile?.n_cols ?? result?.profile?.nCols ?? 0;
  const quality: number | null = result?.profile?.quality_score ?? result?.profile?.qualityScore ?? null;
  // A saved analysis can carry the "still writing" placeholder instead of a summary: that is not a summary.
  const rawNarrative = String(result?.narrative?.text || '').trim();
  const narrativeText = rawNarrative.length > 40 && !/^generando/i.test(rawNarrative) ? rawNarrative : '';

  // The framing numbers and the sections that exist for this result.
  const r: any = result;
  const oddCount = model?.oddCount ?? 0;
  const workKpis: { label: string; value: string; sub?: string; title?: string; tone: string; accent?: string }[] = [
    { label: 'Filas', value: nRows.toLocaleString('es-AR'), sub: 'registros analizados', tone: 'bg-white text-zinc-950 dark:bg-pal-surface-dark dark:text-white' },
    { label: 'Columnas', value: String(nCols), sub: model?.target ? `objetivo: ${model.target}` : undefined, tone: 'bg-white text-zinc-950 dark:bg-pal-surface-dark dark:text-white' },
    ...(quality != null ? [{ label: 'Calidad de datos', value: `${quality}`, sub: 'sobre 100', title: 'Qué tan completa y consistente llegó la planilla', tone: 'bg-pal-soft text-zinc-950 dark:bg-pal-night dark:text-white' }] : []),
    { label: 'Valores raros', value: oddCount.toLocaleString('es-AR'), sub: model?.oddShare != null ? `${oddCount === 1 ? 'fila' : 'filas'} · ${fmtPct(model.oddShare)} % de la planilla` : 'filas para revisar', tone: 'bg-pal-ink text-white dark:bg-black', accent: oddCount > 0 ? 'text-pal-lime' : '' },
    ...(model?.mape != null
      ? [{ label: 'Error de predicción', value: `${fmtPct(model.mape)} %`, sub: 'sobre lo que le escondimos de tus datos', title: 'En promedio, cuánto se desvía la estimación del valor real', tone: 'bg-pal-violet text-white' }]
      : []),
  ];
  // Lo que se midió y no hay: se dice con su motivo (ver `Nothing`).
  const segM = r?.segmentation?.metrics;
  const fiM = (r?.featureImportance || r?.feature_importance)?.metrics;
  const noGroups: string | null = segM?.silueta != null && segM?.error ? tidy(segM.error) : null;
  const noDrivers: string | null = fiM?.r2_fuera_de_muestra != null && fiM?.error ? tidy(fiM.error) : null;
  const workCharts = useMemo(() => (Array.isArray(r?.charts) ? r.charts.filter(Boolean).map(inValueOrder) : []), [r]);
  const workIndex: IndexItem[] = !r ? [] : [
    { id: 't-resumen', label: 'Resumen' },
    ...((r.charts?.length ?? 0) > 0 ? [{ id: 't-graficos', label: 'Gráficos' }] : []),
    ...(model?.fChart ? [{ id: 't-prediccion', label: 'Predicción' }] : []),
    ...(r.segmentation?.scatterData || r.segmentation?.scatter_data || r.segmentation?.radarData || r.segmentation?.radar_data || noGroups ? [{ id: 't-grupos', label: 'Grupos' }] : []),
    ...(r.anomalies?.chartData || r.anomalies?.chart_data ? [{ id: 't-raros', label: 'Valores raros' }] : []),
    ...(r.featureImportance?.chartImportance || r.feature_importance?.chart_importance || r.featureImportance?.chartShap || r.feature_importance?.chart_shap || noDrivers ? [{ id: 't-peso', label: 'Qué pesa más' }] : []),
    ...extraIndex,
  ];

  return (
    <>
      <SectionIndex isDark={isDark} items={workIndex} top={indexTop} />

      {/* The numbers that frame everything else. Five of them in a narrow window: three and two, no orphan. */}
      <div id="t-resumen" className={`scroll-mt-36 grid gap-2.5 sm:gap-3 ${workKpis.length >= 5 ? 'grid-cols-2 md:grid-cols-6 lg:grid-cols-5' : 'grid-cols-2 lg:grid-cols-4'}`}>
        {workKpis.map((k, i) => (
          <div key={k.label} title={k.title} className={`rounded-mio p-5 ${k.tone} ${workKpis.length % 2 === 1 && i === workKpis.length - 1 ? 'col-span-2' : ''} ${workKpis.length >= 5 ? (i < 3 ? 'md:col-span-2' : 'md:col-span-3') : ''} lg:col-span-1`}>
            <p className="text-xs font-bold opacity-90">{k.label}</p>
            <p className={`mt-2 text-3xl sm:text-4xl font-extrabold leading-none tracking-[-0.04em] tabular-nums [overflow-wrap:anywhere] ${k.accent || ''}`}>{k.value}</p>
            {k.sub && <p className="mt-2 text-xs opacity-90">{k.sub}</p>}
          </div>
        ))}
      </div>

      {/* Written summary: the AI's when there is one, otherwise what the data itself shows */}
      <Block span={12} tone="white" isDark={isDark} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className={HEADING}>Resumen de MIO</h3>
          {narrativeText && (
            <span className="rounded-mio-sm bg-pal-soft px-2.5 py-1 text-xs font-bold text-zinc-900 dark:bg-pal-night dark:text-white">Redactado con IA</span>
          )}
        </div>
        {narrativeText ? (
          <>
            <p className="max-w-4xl text-sm sm:text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200">{narrativeText}</p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Es orientativo: lo redacta una IA a partir de tus métricas. No es asesoramiento financiero ni legal.
            </p>
          </>
        ) : model && model.findings.length > 0 ? (
          <ul className="max-w-4xl space-y-1.5 text-sm sm:text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200">
            {model.findings.map((f) => (
              <li key={f.tag}><strong className="font-bold">{f.tag}:</strong> {f.big ? `${f.big} ` : ''}{f.text}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
            MIO procesó la planilla{nRows ? ` (${nRows.toLocaleString('es-AR')} filas, ${nCols} columnas)` : ''}. Los gráficos de abajo muestran lo que hay en los datos.
          </p>
        )}
      </Block>

      {/* Panel de unión relacional si proviene de auto-join */}
      {Boolean((result as any).joinSummary || (result as any).join_summary) && (
        <DatasetJoinPanel joinSummary={(result as any).joinSummary || (result as any).join_summary} isDark={isDark} />
      )}

      {/* Grid Integral de Gráficas y Modelos AutoML */}
      <div className="w-full flex flex-col gap-5">
        {/* Gráficas Exploratorias (Distribuciones, Histogramas, Matrices de Correlación, Boxplots) */}
        {((result as any).charts?.length ?? 0) > 0 && (
          <div id="t-graficos" className="w-full scroll-mt-36">
            <ExploratoryCharts
              isDark={isDark}
              charts={workCharts}
              filename={filename}
            />
          </div>
        )}

        {/* Sección de Proyecciones Temporales AutoML (Fan Charts, Conos de Confianza, RMSE, MAE, R²) */}
        {model?.fChart && (
          <div id="t-prediccion" className="w-full scroll-mt-36">
            <ForecastSection
              isDark={isDark}
              chartData={model.fChart as any}
              metrics={model.fLocal ? undefined : (result as any).forecast?.metrics}
              filename={filename}
            />
          </div>
        )}
        {model?.competition && <CompetitionBlock c={model.competition} isDark={isDark} className="w-full" />}
        {model && !model.fChart && !model.hasSeries && (
          <Nothing title="Sin predicción en el tiempo" text={NO_DATES_REASON} isDark={isDark} />
        )}

        {/* Segmentación K-Means de Clientes / Operaciones (Distribución Donut y Radar de Perfil) */}
        {((result as any).segmentation?.scatterData || (result as any).segmentation?.scatter_data || (result as any).segmentation?.radarData || (result as any).segmentation?.radar_data) && (
          <div id="t-grupos" className="w-full scroll-mt-36">
            <SegmentationSection
              isDark={isDark}
              scatterData={(result as any).segmentation?.scatterData || (result as any).segmentation?.scatter_data}
              radarData={(result as any).segmentation?.radarData || (result as any).segmentation?.radar_data}
              filename={filename}
            />
          </div>
        )}

        {noGroups && <Nothing id="t-grupos" title="Sin grupos claros" text={noGroups} isDark={isDark} />}

        {/* Detección de Anomalías (Isolation Forest) con Gráfico de Dispersión y Tabla Interactiva */}
        {((result as any).anomalies?.chartData || (result as any).anomalies?.chart_data) && (
          <div id="t-raros" className="w-full scroll-mt-36">
            <AnomaliesSection
              isDark={isDark}
              chartData={(result as any).anomalies?.chartData || (result as any).anomalies?.chart_data}
              metrics={(result as any).anomalies?.metrics}
              filename={filename}
            />
          </div>
        )}

        {/* Importancia y Atribución de Variables (Valores SHAP y Gini) */}
        {((result as any).featureImportance?.chartImportance || (result as any).feature_importance?.chart_importance || (result as any).featureImportance?.chartShap || (result as any).feature_importance?.chart_shap) && (
          <div id="t-peso" className="w-full scroll-mt-36">
            <FeatureImportanceSection
              isDark={isDark}
              chartImportance={(result as any).featureImportance?.chartImportance || (result as any).feature_importance?.chart_importance}
              chartShap={(result as any).featureImportance?.chartShap || (result as any).feature_importance?.chart_shap}
              filename={filename}
            />
          </div>
        )}
        {noDrivers && <Nothing id="t-peso" title="Ninguna columna explica el resultado" text={noDrivers} isDark={isDark} />}
      </div>
    </>
  );
};

/**
 * Lo que el motor midió que no hay (grupos que no se separan, columnas que no explican lo que se analiza):
 * también es un resultado, y se dice en lugar de esconder la sección. Solo con esa medición, no con cualquier
 * falla (`silueta`, `r2_fuera_de_muestra` en las métricas).
 */
const Nothing: React.FC<{ id?: string; title: string; text: string; isDark: boolean }> = ({ id, title, text, isDark }) => (
  <Block id={id} span={12} tone="white" isDark={isDark} className="w-full scroll-mt-36">
    <h3 className={HEADING}>{title}</h3>
    <p className={`mt-2 max-w-3xl text-[15px] leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>{text}</p>
  </Block>
);
