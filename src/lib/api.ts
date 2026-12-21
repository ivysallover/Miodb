/**
 * Pasa la respuesta del análisis (del servidor, de la app de escritorio o guardada) a una sola forma,
 * `AnalysisResponseSchema`. Las llamadas al servidor están en `apiClient.ts` (el único cliente HTTP).
 */
import type { AnalysisResponseSchema, ChartSchema, RawAnalysisResponse, RawChart } from '@panel/types/analysis';
import { normalizeChartPayload } from '@panel/components/charts/normalizer';
import { knowColumns } from '@panel/components/charts/columnNames';

const chart = (c: RawChart | null | undefined) => (normalizeChartPayload(c) || undefined) as ChartSchema | undefined;

export function normalizeAnalysisResponse(raw: RawAnalysisResponse | string): AnalysisResponseSchema {
  // Sin respuesta no hay nada que pasar: se devuelve igual, como antes (quien llama ya lo descarta).
  if (!raw) return raw as unknown as AnalysisResponseSchema;
  const data: RawAnalysisResponse = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const p = data.profile || {};
  // Sus columnas se muestran con nombres legibles (columnNames.ts): solo para leer, no cambian.
  knowColumns([
    data.targetCol || data.target_col,
    ...(p.numericColumns || p.numeric_columns || []),
    ...(p.dateColumns || p.date_columns || []),
    ...(p.categoricalColumns || p.categorical_columns || []),
  ]);
  const m = data.anomalies?.metrics;
  const fi = data.featureImportance;
  const fiSnake = data.feature_importance;

  return {
    filename: data.filename || '',
    uploadId: data.uploadId || data.upload_id || '',
    targetCol: data.targetCol || data.target_col || '',
    profile: {
      nRows: p.nRows ?? p.n_rows ?? 0,
      nCols: p.nCols ?? p.n_cols ?? 0,
      qualityScore: p.qualityScore ?? p.quality_score ?? 0,
      qualityLabel: p.qualityLabel ?? p.quality_label ?? 'Media',
      numericColumns: p.numericColumns || p.numeric_columns || [],
      dateColumns: p.dateColumns || p.date_columns || [],
      categoricalColumns: p.categoricalColumns || p.categorical_columns || [],
      suggestedTargets: p.suggestedTargets || p.suggested_targets || [],
    },
    cleaningReport: (data.cleaningReport || data.cleaning_report || { actions: [], duplicatesRemoved: 0, nullsImputed: {} }) as AnalysisResponseSchema['cleaningReport'],
    kpis: data.kpis || {},
    charts: (data.charts || []).map((c) => normalizeChartPayload(c)).filter(Boolean) as ChartSchema[],
    forecast: {
      chartData: chart(data.forecast?.chartData || data.forecast?.chart_data),
      metrics: data.forecast?.metrics || {},
    },
    segmentation: {
      scatterData: chart(data.segmentation?.scatterData || data.segmentation?.scatter_data),
      radarData: chart(data.segmentation?.radarData || data.segmentation?.radar_data),
      metrics: data.segmentation?.metrics || {},
    },
    anomalies: {
      chartData: chart(data.anomalies?.chartData || data.anomalies?.chart_data),
      metrics: m
        ? {
            ...m,
            nAnomalias: m.nAnomalias ?? m.n_anomalias ?? 0,
            pctAnomalias: m.pctAnomalias ?? m.pct_anomalias ?? 0,
            anomaliasDetalle: m.anomaliasDetalle || m.anomalias_detalle || [],
            anomalyRecords: m.anomalyRecords || m.anomaly_records || [],
            sampleRecords: m.sampleRecords || m.sample_records || [],
            tableColumns: m.tableColumns || m.table_columns || [],
            columnRoles: m.columnRoles || m.column_roles || {},
          }
        : {},
    },
    featureImportance: {
      chartImportance: chart(fi?.chartImportance || fiSnake?.chart_importance),
      chartShap: chart(fi?.chartShap || fiSnake?.chart_shap),
      metrics: fi?.metrics || fiSnake?.metrics || {},
    },
    narrative: data.narrative || { text: '', source: '' },
    joinSummary: data.joinSummary || data.join_summary || undefined,
    variation: data.variation ?? null,
  };
}
