import React, { useMemo } from 'react';
import {
  ExploratoryCharts,
  ForecastSection,
  SegmentationSection,
  AnomaliesSection,
  FeatureImportanceSection,
} from '@panel/features/dashboard/components';
import DatasetJoinPanel from '@panel/components/DatasetJoinPanel';
import { Bento } from './Bento';
import { CompetitionBlock } from './Competition';
import { SectionIndex, type IndexItem } from './SectionIndex';
import { Block } from './blocks';
import { Cifra } from '../escritorio/Cifra';
import { HEADING } from '../escritorio/ui';
import { NO_DATES_REASON, buildModel, inValueOrder, pct as fmtPct, tidy } from './insights';

/**
 * "Trabajo": the same analysis as "Presentación", with every chart and metric in sight: the framing
 * numbers, the written summary, then each section (charts, forecast, groups, odd values, what weighs
 * most), all of it computed, with no AI text. The web dashboard and the desktop app show it; `extraIndex` adds the host's own sections to
 * the index (the web's example).
 */
export const ResultadoTrabajo: React.FC<{ result: any; isDark: boolean; filename: string; extraIndex?: IndexItem[]; indexTop?: string }> = ({ result, isDark, filename, extraIndex = [], indexTop }) => {
  const model = useMemo(() => buildModel(result), [result]);
  const nRows = result?.profile?.n_rows ?? result?.profile?.nRows ?? 0;
  const nCols = result?.profile?.n_cols ?? result?.profile?.nCols ?? 0;
  const quality: number | null = result?.profile?.quality_score ?? result?.profile?.qualityScore ?? null;

  // The framing numbers and the sections that exist for this result.
  const r: any = result;
  const oddCount = model?.oddCount ?? 0;
  const workKpis: { label: string; value: string | number; sub?: string; title?: string; tone: string; accent?: string }[] = [
    { label: 'Filas', value: nRows, sub: 'registros analizados', tone: 'bg-white text-zinc-950 dark:bg-pal-surface-dark dark:text-white' },
    { label: 'Columnas', value: nCols, sub: model?.target ? `objetivo: ${model.target}` : undefined, tone: 'bg-white text-zinc-950 dark:bg-pal-surface-dark dark:text-white' },
    ...(quality != null ? [{ label: 'Calidad de datos', value: quality, sub: 'sobre 100', title: 'Qué tan completa y consistente llegó la planilla', tone: 'bg-pal-soft text-zinc-950 dark:bg-pal-night dark:text-white' }] : []),
    { label: 'Valores raros', value: oddCount, sub: model?.oddShare != null ? `${oddCount === 1 ? 'fila' : 'filas'} · ${fmtPct(model.oddShare)} % de la planilla` : 'filas para revisar', tone: 'bg-pal-ink text-white dark:bg-black', accent: oddCount > 0 ? 'text-pal-lime' : '' },
    ...(model?.mape != null
      ? [{ label: 'Error de predicción', value: `${fmtPct(model.mape)} %`, sub: 'sobre lo que le escondimos de tus datos', title: 'En promedio, cuánto se desvía la estimación del valor real', tone: 'bg-pal-violet text-white' }]
      : []),
  ];
  // Lo que se midió y no hay: se dice con su motivo (ver `Nothing`).
  const segM = r?.segmentation?.metrics;
  const fiM = (r?.featureImportance || r?.feature_importance)?.metrics;
  const noGroups: string | null = segM?.silueta != null && segM?.error ? tidy(segM.error) : null;
  const noDrivers: string | null = fiM?.r2_fuera_de_muestra != null && fiM?.error ? tidy(fiM.error) : null;
  const segSizes = r?.segmentation?.scatterData || r?.segmentation?.scatter_data;
  const segProfile = r?.segmentation?.radarData || r?.segmentation?.radar_data;
  const odd = r?.anomalies?.chartData || r?.anomalies?.chart_data;
  const fi = r?.featureImportance || r?.feature_importance;
  const weights = fi?.chartImportance || fi?.chart_importance;
  const pushes = fi?.chartShap || fi?.chart_shap;
  const workCharts = useMemo(() => (Array.isArray(r?.charts) ? r.charts.filter(Boolean).map(inValueOrder) : []), [r]);
  const workIndex: IndexItem[] = !r ? [] : [
    { id: 't-resumen', label: 'Resumen' },
    ...((r.charts?.length ?? 0) > 0 ? [{ id: 't-graficos', label: 'Gráficos' }] : []),
    ...(model?.fChart ? [{ id: 't-prediccion', label: 'Predicción' }] : []),
    ...(segSizes || segProfile || noGroups ? [{ id: 't-grupos', label: 'Grupos' }] : []),
    ...(odd ? [{ id: 't-raros', label: 'Valores raros' }] : []),
    ...(weights || pushes || noDrivers ? [{ id: 't-peso', label: 'Qué pesa más' }] : []),
    ...extraIndex,
  ];

  return (
    <>
      <SectionIndex isDark={isDark} items={workIndex} top={indexTop} />

      {/* The numbers that frame everything else, with what they say. */}
      <div id="t-resumen" className="scroll-mt-36">
        <Bento fijo>
          {workKpis.map((k) => (
            <div key={k.label} data-ancho={2.5} title={k.title} className={`flex flex-col rounded-mio p-5 [container-type:inline-size] ${k.tone}`}>
              <p className="text-xs font-bold opacity-90">{k.label}</p>
              <p className={`mt-2 text-[clamp(1.9rem,22cqi,4rem)] font-extrabold leading-none tracking-[-0.04em] tabular-nums [overflow-wrap:anywhere] ${k.accent || ''}`}>{typeof k.value === 'number' ? <Cifra value={k.value} /> : k.value}</p>
              {k.sub && <p className="mt-auto pt-3 text-[13px] opacity-90">{k.sub}</p>}
            </div>
          ))}

          {/* Written summary: what the data itself shows */}
          <Block span={6} tone="white" isDark={isDark} className="space-y-3">
            <h3 className={HEADING}>Resumen de MIO</h3>
            {model && model.findings.length > 0 ? (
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
        </Bento>
      </div>

      {/* Panel de unión relacional si proviene de auto-join */}
      {Boolean((result as any).joinSummary || (result as any).join_summary) && (
        <DatasetJoinPanel joinSummary={(result as any).joinSummary || (result as any).join_summary} isDark={isDark} />
      )}

      {(r.charts?.length ?? 0) > 0 && (
        <div id="t-graficos" className="scroll-mt-36">
          <ExploratoryCharts isDark={isDark} charts={workCharts} filename={filename} />
        </div>
      )}

      {/* La estimación y quién la ganó, los grupos, lo que se sale y lo que pesa: cada uno, si está. */}
      <Bento>
        {model?.fChart && <ForecastSection id="t-prediccion" isDark={isDark} chartData={model.fChart as any} metrics={model.fLocal ? undefined : r.forecast?.metrics} filename={filename} />}
        {model?.competition && <CompetitionBlock c={model.competition} isDark={isDark} />}
        {model && !model.fChart && !model.hasSeries && <Nothing title="Sin predicción en el tiempo" text={NO_DATES_REASON} isDark={isDark} />}
        {(segSizes || segProfile) && <SegmentationSection id="t-grupos" isDark={isDark} scatterData={segSizes} radarData={segProfile} filename={filename} />}
        {noGroups && <Nothing id="t-grupos" title="Sin grupos claros" text={noGroups} isDark={isDark} />}
        {odd && <AnomaliesSection id="t-raros" isDark={isDark} chartData={odd} metrics={r.anomalies?.metrics} filename={filename} />}
        {(weights || pushes) && <FeatureImportanceSection id="t-peso" isDark={isDark} chartImportance={weights} chartShap={pushes} filename={filename} />}
        {noDrivers && <Nothing id="t-peso" title="Ninguna columna explica el resultado" text={noDrivers} isDark={isDark} />}
      </Bento>
    </>
  );
};

/**
 * Lo que el motor midió que no hay (grupos que no se separan, columnas que no explican lo que se analiza):
 * también es un resultado, y se dice en lugar de esconder la sección. Solo con esa medición, no con cualquier
 * falla (`silueta`, `r2_fuera_de_muestra` en las métricas).
 */
const Nothing: React.FC<{ id?: string; title: string; text: string; isDark: boolean }> = ({ id, title, text, isDark }) => (
  <Block id={id} span={6} tone="white" isDark={isDark} className="scroll-mt-36">
    <h3 className={HEADING}>{title}</h3>
    <p className={`mt-2 max-w-3xl text-[15px] leading-relaxed ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>{text}</p>
  </Block>
);
