/**
 * Text as people read it. The analysis engine writes titles and subtitles without accents and
 * with raw column names ("Relacion ... entre altitude_mean_meters y avg_temp_c"); this is the
 * one place that turns them into readable Spanish for both dashboard views.
 */

import { columnName, knownColumns } from './columnNames';

/**
 * "acidity_score" → "acidity score": column names as people read them. A known column of what is on
 * screen (`knowColumns`) gets its readable name ("cliente_id" → "Código de cliente", columnNames.ts).
 */
export const pretty = (s: any): string => columnName(String(s ?? '')) ?? String(s ?? '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The known columns inside a sentence, with their readable names (lower case unless they start it). */
/** Las comillas de la app son las comunes; el motor escribe las angulares. */
export const comillas = (s: string): string => s.replace(/[«»]/g, '"');

export const columnsIn = (s: string): string => {
  let out = s;
  for (const [raw, nice] of knownColumns()) {
    if (raw === nice || !out.includes(raw)) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}_])${escape(raw)}(?![\\p{L}\\p{N}_])`, 'gu');
    out = out.replace(re, (_m, at: number) => (at === 0 || /^[A-ZÁÉÍÓÚ]{2}/.test(nice) ? nice : nice.charAt(0).toLowerCase() + nice.slice(1)));
  }
  return comillas(out);
};

// Unaccented word → the way it is written. Matched as whole words, case kept.
const WORDS: Record<string, string> = {
  relacion: 'relación', correlacion: 'correlación', correlaciones: 'correlaciones', distribucion: 'distribución',
  dispersion: 'dispersión', segmentacion: 'segmentación', evolucion: 'evolución', prediccion: 'predicción',
  proyeccion: 'proyección', deteccion: 'detección', atribucion: 'atribución', variacion: 'variación',
  concentracion: 'concentración', participacion: 'participación', informacion: 'información',
  anomalia: 'anomalía', anomalias: 'anomalías', atipico: 'atípico', atipicos: 'atípicos', atipica: 'atípica', atipicas: 'atípicas',
  categoria: 'categoría', categorias: 'categorías', mayoria: 'mayoría', mas: 'más', tambien: 'también', segun: 'según',
  maximo: 'máximo', minimo: 'mínimo', periodo: 'período', ultimo: 'último', ultimos: 'últimos', numero: 'número',
  analisis: 'análisis', grafico: 'gráfico', graficos: 'gráficos', metrica: 'métrica', metricas: 'métricas',
  estadistica: 'estadística', linea: 'línea', debil: 'débil', tipico: 'típico', tipica: 'típica',
  lidera: 'va primero',
};
const WORD_RE = new RegExp(`\\b(${Object.keys(WORDS).join('|')})\\b`, 'gi');

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Títulos del motor que todavía suenan técnicos (los de la web: el de escritorio ya escribe los nuevos), en
 * castellano llano. Se miran con las tildes ya puestas y valen solo para el título entero.
 */
const TITLES: [RegExp, (...m: string[]) => string][] = [
  [/^detección de anomalías$/i, () => 'Lo que se sale de lo normal'],
  [/^distribución de segmentos$/i, () => 'Cuántas filas hay en cada grupo'],
  [/^perfil: (.+) por segmento$/i, (_, c) => `Promedio de ${c.toLowerCase()} en cada grupo`],
  [/^evolución temporal de (.+)$/i, (_, c) => `${upper(c)} en el tiempo`],
];

/** "Segmento Estrella" → "Grupo estrella": los nombres de los grupos, como los escribe la app. */
export const groupName = (s: string) =>
  s.replace(/\bSegmento (Estrella|Activo|Ocasional|Dormido|Nuevo|Fiel|en Riesgo|\d+)\b/g, (_, w: string) => `Grupo ${w.toLowerCase()}`);

/** Readable title or sentence: no underscores, accents back, decimal comma, no stray quotes. */
export const tidy = (s: any): string => {
  const out = groupName(pretty(columnsIn(String(s ?? ''))))
    .replace(WORD_RE, (m) => {
      const to = WORDS[m.toLowerCase()];
      return m[0] === m[0].toUpperCase() ? upper(to) : to;
    })
    .replace(/(\d)\.(\d)/g, '$1,$2')
    // Las cifras del motor en miles y millones («22,3K», «3,8M»), como en el resto de la app.
    .replace(/(\d)K\b/g, '$1 mil')
    .replace(/(\d)M\b/g, '$1 M')
    .replace(/['‘’]/g, '');
  for (const [re, to] of TITLES) {
    const m = re.exec(out);
    if (m) return to(...m);
  }
  return out;
};

/**
 * Un porcentaje para leer: entero desde 10, con un decimal debajo. Un valor que no es 100 nunca se
 * escribe "100" ni uno que no es 0 se escribe "0" (99,7 % y 0,3 % suman 100; "100 %" y "0,3 %" no):
 * en esos bordes se suman decimales, hasta tres.
 */
export const pct = (x: number) => {
  const a = Math.abs(x);
  const shown = (d: number) => Math.round(a * 10 ** d) / 10 ** d;
  let d = a < 10 ? 1 : 0;
  while (d < 3 && a !== 0 && ((shown(d) === 100 && a !== 100) || shown(d) === 0)) d++;
  return a.toLocaleString('es-AR', { maximumFractionDigits: d });
};
