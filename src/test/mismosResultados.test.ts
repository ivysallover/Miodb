import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { normalizeAnalysisResponse } from '@/lib/api';
import { buildModel, chartEntries, summaryText } from '@/components/dashboard/insights';
import { buildChartOptions } from '@panel/components/charts/builders';
import { prepareSafeDataset } from '@panel/components/charts/helpers';
import { normalizeChartPayload } from '@panel/components/charts/normalizer';

/**
 * Lo que la pantalla dice y dibuja con los análisis de verdad del motor (sus fotos, `desktop/engine/tests/fotos`):
 * el mismo análisis se lee siempre igual, sin cambiarlo y sin que se escape un NaN o un undefined.
 */
const FOTOS = 'desktop/engine/tests/fotos';
const casos = ['csv', 'csv_analisis', 'csv_limpieza', 'xlsx']
  .flatMap((d) => readdirSync(`${FOTOS}/${d}`).map((f) => `${d}/${f}`))
  .map((f) => [f, readFileSync(`${FOTOS}/${f}`, 'utf8')] as const)
  .filter(([, text]) => !JSON.parse(text).analisis.error);

const enPantalla = (raw: any) => {
  const result = normalizeAnalysisResponse(raw);
  const model = buildModel(result);
  const entries = chartEntries(model);
  return JSON.stringify({
    resumen: summaryText(model, 'planilla'),
    textos: entries.map((e) => e.insight),
    graficos: entries.map((e) => {
      const chart = normalizeChartPayload(e.chart)!;
      return buildChartOptions(chart, prepareSafeDataset(chart), false, false, 600);
    }),
  });
};

it('hay análisis para mirar', () => expect(casos.length).toBeGreaterThan(40));

it.each(casos)('%s se lee siempre igual', (_, text) => {
  const raw = JSON.parse(text).analisis;
  const first = enPantalla(raw);
  expect(enPantalla(raw)).toBe(first);
  expect(raw).toEqual(JSON.parse(text).analisis);
  expect(JSON.parse(first).resumen).not.toMatch(/NaN|undefined|Infinity|\bnull\b/);
  expect(JSON.stringify(JSON.parse(first).textos)).not.toMatch(/NaN|undefined|Infinity/);
});
