export interface ProfileSchema {
  nRows: number;
  nCols: number;
  qualityScore: number;
  qualityLabel: string;
  numericColumns: string[];
  dateColumns: string[];
  categoricalColumns: string[];
  suggestedTargets: string[];
}

export interface ColumnTransformationLogSchema {
  column: string;
  originalType: string;
  finalType: string;
  inferredRole: string;
  /**
   * NOTA DE CONTRATO (Decimal):
   * Si isDecimalMode es true o finalType es 'Decimal', los valores numéricos
   * viajan serializados como string (`str`) en JSON para preservar precisión contable centavo a centavo.
   * La UI / tabla interactiva debe usar formateadores seguros y no llamar a .toFixed() directamente.
   */
  isDecimalMode?: boolean;
  nullsDetected: number;
  nullsImputed: number;
  imputationStrategy?: string;
  outliersDetected: number;
  outlierActionApplied?: string;
  currencyCleaned: boolean;
  datesParsed: boolean;
  ambiguousDatesDetected: number;
}

export interface CleaningReportSchema {
  actions: string[];
  duplicatesRemoved: number;
  nullsImputed: Record<string, number>;
  columnLogs?: ColumnTransformationLogSchema[];
}

export interface ChartMetadataSchema {
  title: string;
  insightSubtitle: string;
  sourceMetric: string;
}

export interface LayoutDirectivesSchema {
  chartType: string;
  xAxisType: string;
  yAxisType: string;
  isLogScale: boolean;
  hasTimeGaps: boolean;
  highCardinality: boolean;
  showConfidenceBands: boolean;
}

export interface DatasetSchema {
  dimensions: string[];
  source: Record<string, any>[];
}

export interface ChartSchema {
  chartId: string;
  metadata: ChartMetadataSchema;
  layoutDirectives: LayoutDirectivesSchema;
  dataset: DatasetSchema;
}

export interface ForecastMetricsSchema {
  ultimoValorReal?: number;
  valorFinalForecast?: number;
  tendenciaPct?: number;
  periodos?: number;
  motor?: string;
  mae?: number;
  rmse?: number;
  mape?: number;
  precisionPct?: number;
  r2?: number;
  confianza?: string;
  validacion?: string;
  frecuencia?: string;
  error?: string;
}

export interface ForecastSchema {
  chartData?: ChartSchema;
  metrics: ForecastMetricsSchema;
}

export interface SegmentationMetricsSchema {
  k?: number;
  varianzaExplicadaPca?: number;
  distribucion?: Record<string, number>;
  perfil?: Record<string, any>[];
  error?: string;
}

export interface SegmentationSchema {
  scatterData?: ChartSchema;
  radarData?: ChartSchema;
  metrics: SegmentationMetricsSchema;
}

export interface AnomalyMetricsSchema {
  nAnomalias?: number;
  pctAnomalias?: number;
  anomaliasDetalle?: string[];
  anomalyRecords?: Record<string, any>[];
  sampleRecords?: Record<string, any>[];
  tableColumns?: string[];
  columnRoles?: Record<string, string>;
  // snake_case fallbacks
  n_anomalias?: number;
  pct_anomalias?: number;
  anomalias_detalle?: string[];
  /** Las ventas con el monto en negativo, aparte de los errores (motor de escritorio). */
  devoluciones?: { columna: string; filas: number; suma: number; texto: string };
  anomaly_records?: Record<string, any>[];
  sample_records?: Record<string, any>[];
  table_columns?: string[];
  column_roles?: Record<string, string>;
  error?: string;
}

export interface AnomaliesSchema {
  chartData?: ChartSchema;
  metrics: AnomalyMetricsSchema;
}

export interface FeatureImportanceMetricsSchema {
  topFeatures?: Record<string, any>[];
  shapSummary?: Record<string, number>;
  nFeatures?: number;
  shapDisponible?: boolean;
  error?: string;
}

export interface FeatureImportanceSchema {
  chartImportance?: ChartSchema;
  chartShap?: ChartSchema;
  metrics: FeatureImportanceMetricsSchema;
}

export interface NarrativeSchema {
  text?: string;
  source?: string;
}

export interface JoinStepSchema {
  left: string;
  right: string;
  key: string;
  type: string;
  rows_before: number;
  rows_after: number;
}

export interface JoinSummarySchema {
  tables_detected: string[];
  join_keys: string[];
  total_rows: number;
  total_columns?: number;
  message?: string;
  join_log: JoinStepSchema[];
}

export interface AnalysisResponseSchema {
  filename: string;
  uploadId?: string;
  targetCol?: string;
  profile: ProfileSchema;
  cleaningReport: CleaningReportSchema;
  kpis: Record<string, any>;
  charts: ChartSchema[];
  forecast: ForecastSchema;
  segmentation: SegmentationSchema;
  anomalies: AnomaliesSchema;
  featureImportance: FeatureImportanceSchema;
  narrative: NarrativeSchema;
  joinSummary?: JoinSummarySchema;
  /** Por qué cambió: solo la app de escritorio lo calcula (`desktop/engine/src/variation.rs`). */
  variation?: VariationSchema | null;
}

/** Un período comparado: desde y hasta (AAAA-MM-DD) y el total de lo que se mira. */
export interface VariationPeriod { desde: string; hasta: string; total: number | null }

/** Un valor de una categoría: cuánto tenía antes y después, y si es nuevo, se perdió o sigue ("Otros" no tiene estado). */
export interface VariationValue {
  valor: string;
  antes: number;
  despues: number;
  diferencia: number;
  filas: [number, number];
  estado: 'nuevo' | 'perdido' | 'sigue' | null;
}

export interface VariationCategory {
  nombre: string;
  distintos: number;
  valores: VariationValue[];
  nuevos: { cantidad: number; suma: number };
  perdidos: { cantidad: number; suma: number };
  explica: number;
}

/** Qué se compara: el último mes contra el anterior o contra el mismo del año pasado, el último trimestre igual. */
export type VariationCompare = 'mes' | 'mes_anio' | 'trimestre' | 'trimestre_anio';

export interface VariationSchema {
  columna: string;
  periodo: 'mes' | 'trimestre' | 'semana';
  /** Qué comparación es y cuáles se pueden elegir con esta planilla (los análisis guardados antes no las traen). */
  comparacion?: VariationCompare | 'semana';
  comparaciones?: (VariationCompare | 'semana')[];
  parcial: boolean;
  antes: VariationPeriod;
  despues: VariationPeriod;
  diferencia: number;
  variacion: number | null;
  categorias: VariationCategory[];
  precio_cantidad: {
    cantidad_columna: string;
    producto_columna: string;
    cantidad: number;
    precio: number;
    nuevos: number;
    perdidos: number;
    resto: number;
    unidades: [number, number];
    precios: number | null;
  } | null;
  anio_anterior: VariationPeriod | null;
}

// ---------------------------------------------------------------------------
// La respuesta tal como llega, antes de normalizarla
// ---------------------------------------------------------------------------

/** Un gráfico como lo manda el motor: `normalizeChartPayload` lo pasa a `ChartSchema` (acepta varias formas). */
export type RawChart = Record<string, unknown>;

/** El perfil como llega: el servidor y la app de escritorio lo mandan en camelCase; snake_case también se acepta. */
export interface RawProfile extends Partial<ProfileSchema> {
  n_rows?: number;
  n_cols?: number;
  quality_score?: number;
  quality_label?: string;
  numeric_columns?: string[];
  date_columns?: string[];
  categorical_columns?: string[];
  suggested_targets?: string[];
}

export interface RawCleaningReport extends Partial<CleaningReportSchema> {
  duplicates_removed?: number;
  nulls_imputed?: Record<string, number>;
}

/**
 * La respuesta de `/analyze` y `/analyze/multi` (y la de la app de escritorio) tal como llega, con sus dos
 * formas de escribir los nombres. `normalizeAnalysisResponse` (`src/lib/api.ts`) la pasa a `AnalysisResponseSchema`.
 */
export interface RawAnalysisResponse {
  filename?: string;
  upload_id?: string;
  uploadId?: string;
  target_col?: string;
  targetCol?: string;
  profile?: RawProfile;
  cleaning_report?: RawCleaningReport;
  cleaningReport?: RawCleaningReport;
  kpis?: Record<string, any>;
  charts?: (RawChart | null)[];
  forecast?: { chart_data?: RawChart | null; chartData?: RawChart | null; metrics?: ForecastMetricsSchema & Record<string, any> };
  segmentation?: {
    scatter_data?: RawChart | null;
    scatterData?: RawChart | null;
    radar_data?: RawChart | null;
    radarData?: RawChart | null;
    metrics?: SegmentationMetricsSchema;
  };
  anomalies?: { chart_data?: RawChart | null; chartData?: RawChart | null; metrics?: AnomalyMetricsSchema & Record<string, any> };
  feature_importance?: { chart_importance?: RawChart | null; chart_shap?: RawChart | null; metrics?: FeatureImportanceMetricsSchema };
  featureImportance?: { chartImportance?: RawChart | null; chartShap?: RawChart | null; metrics?: FeatureImportanceMetricsSchema };
  narrative?: NarrativeSchema;
  join_summary?: JoinSummarySchema;
  joinSummary?: JoinSummarySchema;
  variation?: VariationSchema | null;
}

/** Lo que devuelve `/logs` (panel de administración). */
export interface EngineLogsSchema {
  ram_mb?: number;
  uptime_seconds?: number;
  logs?: unknown[];
}

/** Lo que se manda a `/export/pptx` para armar la presentación. */
export interface ReportExportPayload {
  filename: string;
  target_col: string;
  kpis: object;
  narrative_text: string;
  profile: object;
  anomaly_metrics: object;
  forecast_metrics: object;
  segmentation_metrics: object;
  chart_images: unknown;
}
