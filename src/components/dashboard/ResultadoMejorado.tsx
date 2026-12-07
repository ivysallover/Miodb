import React, { useMemo, useRef, useState } from 'react';
import { AnomalyTableInspector } from '../../../dashboard-ia/frontend/src/features/dashboard/components/AnomalyTableInspector';
import { Block, ChartBlock, FINDING_TONES, FindingBlock, H2, NoteBody, findingSpans, type Tone } from './blocks';
import { CompetitionBlock } from './Competition';
import { PorQue, priceText } from './PorQue';
import { plainCleaning } from './limpieza';
import { NO_DATES_REASON, anomalyInsight, buildModel, chartEntries, forecastInsight, isWide, kindOf, noForecastReason, pickFeatured, richness, tidy, type ChartEntry, type Finding, type Insight } from './insights';

/**
 * "Presentación": the same analysis the "Trabajo" view shows, told in the order a business owner
 * asks (what MIO found → the charts that back it → what is coming → why → what to review → what
 * to do). Every chart sits next to a note that reads it out loud, so nobody has to know how to
 * read a chart to follow along.
 *
 * It draws every chart with the classic renderer (same chart selection, same tooltips), so it
 * works with any sheet the classic works with. Nothing here calls the API, and nothing is stated
 * unless the data for it is really there (see insights.ts).
 *
 * Where a number comes from: "Para revisar" opens the rows that stand out, and when the host can read
 * the sheet (the desktop app passes `onRows`), "Dónde está la diferencia" shows the rows of each group.
 */

interface Props { result: any; isDark: boolean; onRows?: (rows: NonNullable<Finding['rows']>) => void }

// [chart, note, note first]: sizes and sides rotate so the grid stays lively instead of a uniform stack.
const PATTERNS: [number, number, boolean][] = [[8, 4, false], [7, 5, true], [7, 5, false], [8, 4, true]];
// The notes' colours, in turn; `pick` skips the one right above, so no block sits on one of its own kind.
/** Los tipos de bloque de las notas, en orden (`sage` claro y `shade` oscuro, de los colores 5.º y 6.º de la paleta). */
const NOTE_TONES: Tone[] = ['lav', 'violet', 'sage', 'mute', 'deep', 'shade', 'dusk', 'ink'];
const CHART_TONES: Tone[] = ['white', 'paper'];
/** The first tone of `from` (starting at `start`) that is not in `avoid`. */
const pick = (from: Tone[], avoid: Tone[], start = 0): Tone => {
  for (let k = 0; k < from.length; k++) {
    const t = from[(start + k) % from.length];
    if (!avoid.includes(t)) return t;
  }
  return from[start % from.length];
};
const LIFT = 'transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] hover:-translate-y-1';
const COUNT = ['Una cosa', 'Dos cosas', 'Tres cosas'];

export const ResultadoMejorado: React.FC<Props> = ({ result, isDark, onRows }) => {
  const m = useMemo(() => buildModel(result), [result]);
  // The short version first: the charts with the most to tell. The rest is one click away.
  const { featured, rest } = useMemo(() => pickFeatured(chartEntries(m)), [m]);
  const [showAll, setShowAll] = useState(false);
  const fIns = useMemo(() => forecastInsight(m), [m]);
  const aIns = useMemo(() => anomalyInsight(m), [m]);

  const filename = String(result?.filename || 'dataset');
  const cleaning: string[] = Array.isArray(result?.cleaningReport?.actions) ? plainCleaning(result.cleaningReport.actions.map(String)) : [];
  const oddRows = useRef<HTMLDetailsElement>(null);
  const showOdd = () => {
    if (!oddRows.current) return;
    oddRows.current.open = true;
    oddRows.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Advice that does not depend on the data ("correlation is not causation") is said the first time only.
  const saidLook = new Set<string>();
  const once = (i: Insight): Insight => {
    if (!i.look) return i;
    if (saidLook.has(i.look)) return { ...i, look: undefined };
    saidLook.add(i.look);
    return i;
  };
  let turn = 0;
  // What ended up right above, on the left and on the right half of the grid: the next row avoids it.
  let above: { left: Tone; right: Tone } = { left: 'white', right: 'white' };
  const row = (left: Tone, right: Tone = left) => {
    above = { left, right };
  };
  /** A chart and, next to it, the colour block that reads it. A note with little to say gets a narrow slot. */
  const pair = (e: Pick<ChartEntry, 'key' | 'chart' | 'kicker' | 'title'> & { insight: Insight }, noteKicker = 'En una frase') => {
    const idx = turn++;
    const wide = isWide(e.chart);
    const insight = once(e.insight);
    const rich = richness(insight) >= 3;
    const [cs, ns, noteFirst] = !rich ? ([9, 3, idx % 2 === 1] as [number, number, boolean]) : wide ? ([8, 4, idx % 2 === 1] as [number, number, boolean]) : PATTERNS[idx % PATTERNS.length];
    const [noteAbove, chartAbove] = noteFirst ? [above.left, above.right] : [above.right, above.left];
    const chartTone = pick(CHART_TONES, [chartAbove], idx);
    const tone = pick(NOTE_TONES, [noteAbove, chartTone], idx);
    if (noteFirst) row(tone, chartTone);
    else row(chartTone, tone);
    const chart = <ChartBlock key={`${e.key}-chart`} span={cs} chart={e.chart} id={`${filename}-${e.key}`} kicker={e.kicker} title={e.title} isDark={isDark} minH={wide ? 440 : 400} tone={chartTone as 'white' | 'paper'} />;
    const note = (
      <Block key={`${e.key}-note`} span={ns} tone={tone} kicker={noteKicker} isDark={isDark} className={`${LIFT} ${noteFirst ? 'lg:order-first' : ''}`}>
        <NoteBody insight={insight} tone={tone} isDark={isDark} size={ns <= 3 ? 'sm' : 'md'} hint={kindOf(e.chart).hint} />
      </Block>
    );
    // On a phone the chart always comes first and its note right under it; on desktop the side alternates.
    return (
      <div key={e.key} className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:col-span-12 lg:grid-cols-12">
        {chart}
        {note}
      </div>
    );
  };

  // The forecast has its own chart and note below (same figure, range and hit rate): the headline
  // row does not say it a second time.
  const findings = m.fChart && fIns ? m.findings.filter((f) => f.tag !== 'Qué viene') : m.findings;
  const fSpans = findingSpans(findings.length);
  const stepsSpan = cleaning.length ? 7 : 12;
  // The rows that are not a chart and its note: their tones, picked in the order they are drawn.
  const afterFindings = () => (findings.length ? row(FINDING_TONES[0], FINDING_TONES[findings.length - 1]) : row('mute'));
  const v = result?.variation;
  const afterWhy = () => {
    if (!v) return;
    if (priceText(v)) row('violet');
    else row('ink', v.categorias?.[0] ? 'white' : 'ink');
  };

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:gap-3 lg:grid-cols-12">
      {/* 1. What MIO found */}
      {findings.length > 0
        ? findings.map((f, i) => (
              <FindingBlock key={`finding-${i}`} finding={f} span={fSpans[i]} tone={FINDING_TONES[i]} isDark={isDark}>
                  {/* De dónde sale: las filas que lo explican. */}
                  {((f.rows && onRows) || (f.odd && (m.anomalyRecords.length > 0 || m.sampleRecords.length > 0))) && (
                    <button
                      type="button"
                      data-no-print
                      onClick={() => (f.rows && onRows ? onRows(f.rows) : showOdd())}
                      className={`self-start rounded-mio-sm text-sm font-bold underline underline-offset-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pal-lime ${f.detail ? '' : 'mt-auto'}`}
                    >
                      {f.odd ? 'Ver los registros' : 'Ver las filas'} →
                    </button>
                  )}
              </FindingBlock>
            ))
        : (
          <Block span={12} tone="mute" kicker="Resumen" isDark={isDark}>
            <p className="text-xl font-semibold">MIO procesó la planilla, pero no encontró nada para destacar con estos datos.</p>
          </Block>
        )}

      {afterFindings()}
      {/* 1b. Why it changed: the last period against the one before (desktop engine only) */}
      {result?.variation && <PorQue v={result.variation} isDark={isDark} onRows={onRows} />}
      {afterWhy()}

      {/* 2. What is coming: the classic forecast chart, read out loud */}
      {m.fChart && fIns
        ? pair({ key: 'forecast', chart: m.fChart, kicker: 'Qué viene', title: tidy(m.fChart.metadata?.title || 'Predicción'), insight: fIns }, m.fLocal ? 'Proyección simple' : 'La estimación')
        : m.hasSeries && (
            <Block span={12} tone={(() => { const t = pick(['ink', 'deep'], [above.left, above.right]); row(t); return t; })()} kicker="Qué viene" isDark={isDark}>
              <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-12">
                <h3 className={H2}>Sin predicción esta vez.</h3>
                <div className="mt-3 lg:mt-0">
                  <p className="max-w-2xl text-base leading-relaxed text-white/75">{noForecastReason(m.fErr)}</p>
                  {m.fErr && (
                    <details className="mt-3 text-sm text-white/60">
                      <summary className="cursor-pointer font-medium">Detalle técnico</summary>
                      <p className="mt-2 font-mono text-xs">{String(m.fErr)}</p>
                    </details>
                  )}
                </div>
              </div>
            </Block>
          )}
      {!m.fChart && !m.hasSeries && (
        <Block span={12} tone={(() => { const t = pick(['mute', 'dusk'], [above.left, above.right]); row(t); return t; })()} kicker="Qué viene" isDark={isDark}>
          <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center lg:gap-12">
            <h3 className={H2}>Sin predicción en el tiempo.</h3>
            <p className="mt-3 max-w-2xl text-base leading-relaxed lg:mt-0">{NO_DATES_REASON}</p>
          </div>
        </Block>
      )}

      {m.competition && (m.fChart || m.hasSeries) && <CompetitionBlock c={m.competition} isDark={isDark} />}
      {m.competition && (m.fChart || m.hasSeries) && row('white')}

      {/* 3. The charts behind the findings: same selection the classic panel makes */}
      {featured.map((e) => pair(e))}
      {rest.length > 0 && (
        <Block span={12} tone={(() => { const t = pick(['mute', 'dusk', 'deep', 'lav'], [above.left, above.right]); row(t); return t; })()} isDark={isDark}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-3xl text-base font-semibold leading-snug sm:text-lg">
              Estos son los {featured.length} gráficos con más para contar. {rest.length === 1 ? 'Queda 1 más' : `Quedan ${rest.length} más`}, con menos novedad.
            </p>
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll((v) => !v)}
              className="min-h-[44px] shrink-0 rounded-mio-sm bg-pal-violet px-5 text-sm font-bold text-white transition-all duration-200 hover:bg-pal-violet-strong active:scale-[0.97] cursor-pointer"
            >
              {showAll ? 'Ocultar el resto' : `Ver ${rest.length === 1 ? 'el que falta' : `los ${rest.length} que faltan`}`}
            </button>
          </div>
        </Block>
      )}
      {showAll && rest.map((e) => pair(e))}

      {/* 4. What to review */}
      {m.aChart && aIns && (
        <>
          {m.aPlottable
            ? pair({ key: 'anomalies', chart: m.aChart, kicker: 'Para revisar', title: tidy(m.aChart.metadata?.title || 'Registros fuera de lo normal'), insight: aIns }, 'Fuera de lo normal')
            : (
              (() => {
                const t = pick(['ink', 'deep', 'violet'], [above.left]);
                row(t, above.right);
                return (
                  <Block span={4} tone={t} kicker="Para revisar" isDark={isDark} className={LIFT}>
                    <NoteBody insight={aIns} tone={t} isDark={isDark} />
                  </Block>
                );
              })()
            )}
          {(m.anomalyRecords.length > 0 || m.sampleRecords.length > 0) && (
            <Block span={m.aPlottable ? 12 : 8} tone={(() => { const t = pick(CHART_TONES, m.aPlottable ? [above.left, above.right] : [above.right]); row(m.aPlottable ? t : above.left, t); return t; })()} kicker="Uno por uno" isDark={isDark}>
              <details ref={oddRows} open={!m.aPlottable} className="scroll-mt-4">
                <summary className="cursor-pointer text-lg font-bold">Ver los registros fuera de lo normal</summary>
                <div className="mt-4">
                  <AnomalyTableInspector anomalyRecords={m.anomalyRecords} sampleRecords={m.sampleRecords} tableColumns={m.tableColumns} columnRoles={m.columnRoles} filename={filename} isDark={isDark} />
                </div>
              </details>
            </Block>
          )}
        </>
      )}

      {/* 5. What to do now, and what MIO did to the sheet */}
      {m.steps.length > 0 && (
        <Block span={stepsSpan} tone={pick(['violet', 'deep'], [above.left])} kicker="Qué hacer ahora" isDark={isDark}>
          <h3 className={H2}>{COUNT[m.steps.length - 1]} para hacer con esto.</h3>
          <ol className={`mt-6 grid flex-1 gap-2.5 ${stepsSpan === 12 ? 'sm:grid-cols-3' : ''}`}>
            {m.steps.map((s, i) => (
              <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 rounded-mio-sm bg-white/[0.1] p-4 sm:p-5">
                <span className="flex h-7 w-7 items-center justify-center rounded-mio-sm bg-pal-lime text-sm font-bold tabular-nums text-pal-ink">{i + 1}</span>
                <div>
                  <p className="text-lg font-bold leading-tight tracking-[-0.02em]">{s.title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-white">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Block>
      )}
      {cleaning.length > 0 && (
        <Block span={m.steps.length ? 5 : 12} tone={pick(['mute', 'dusk'], [above.right])} kicker="Antes de analizar" isDark={isDark}>
          <h3 className="text-xl font-extrabold leading-[1.1] tracking-[-0.03em] sm:text-2xl">Qué hizo MIO con tu planilla.</h3>
          <ul className="mt-4 space-y-2 text-sm">
            {cleaning.slice(0, 5).map((a, i) => (
              <li key={i} className="flex gap-3"><span aria-hidden className="font-mono text-pal-violet">✓</span><span>{a}</span></li>
            ))}
          </ul>
          {cleaning.length > 5 && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-bold">Ver {cleaning.length - 5} más</summary>
              <ul className="mt-2 space-y-2">
                {cleaning.slice(5).map((a, i) => (
                  <li key={i} className="flex gap-3"><span aria-hidden className="font-mono text-pal-violet">✓</span><span>{a}</span></li>
                ))}
              </ul>
            </details>
          )}
        </Block>
      )}
    </div>
  );
};

export default ResultadoMejorado;
