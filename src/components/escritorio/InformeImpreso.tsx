import React, { Suspense, lazy, useMemo } from 'react';
import { anomalyInsight, buildModel, cap, chartEntries, forecastInsight, pickFeatured, tidy, type Chart, type Insight } from '@/components/dashboard/insights';
import { plainCleaning } from '@/components/dashboard/limpieza';
import { moved, periodNames, stateTags } from '@/components/dashboard/PorQue';
import { Membrete } from './Informe';
import type { Summary } from './resumen';
import type { Brand } from './usePreferences';
import type { Result } from './desktop';

const DynamicChartRenderer = lazy(() => import('@panel/components/DynamicChartRenderer'));

/**
 * Cuánto entra en el informe. Es para leer, no para revisar la planilla: lo que sobra queda en MIO, y el
 * informe dice cuánto quedó afuera.
 */
const LIMITS = {
  /** Gráficos además de la predicción: los que más tienen para decir (`pickFeatured`). */
  charts: 4,
  /** Datos sueltos debajo de cada gráfico. */
  facts: 3,
  /** Valores de la categoría que más movió el cambio. */
  whyRows: 5,
  /** Registros raros de muestra, y sus columnas (la analizada primero). */
  oddRows: 5,
  oddColumns: 4,
  /** Cosas que hizo la limpieza. */
  cleaning: 4,
};

const cell = (v: unknown) => (v == null ? '' : typeof v === 'number' ? v.toLocaleString('es-AR', { maximumFractionDigits: 2 }) : String(v).replace(/ 00:00:00$/, ''));
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('es-AR')} ${n === 1 ? one : many}`;

/** El título de cada parte: una etiqueta chica en violeta y el titular. */
const Titulo: React.FC<{ kicker: string; children: React.ReactNode }> = ({ kicker, children }) => (
  <>
    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-pal-violet">{kicker}</p>
    <h2 className="mt-1 text-[22px] font-extrabold leading-tight tracking-[-0.025em]">{children}</h2>
  </>
);

/** Un gráfico con lo que dice: la frase que lo lee arriba, el dibujo y a lo sumo tres datos. No se parte entre dos hojas. */
const Grafico: React.FC<{ kicker: string; title: string; chart: Chart; insight: Insight | null }> = ({ kicker, title, chart, insight }) => (
  <section className="mt-9 break-inside-avoid">
    <Titulo kicker={kicker}>{title}</Titulo>
    {insight?.text && <p className="mt-2 max-w-[150mm] text-[14px] leading-snug text-zinc-700">{insight.text}</p>}
    <div className="mt-3 h-[230px] w-full">
      <Suspense fallback={null}>
        <DynamicChartRenderer payload={chart as never} height="fill" forPaper />
      </Suspense>
    </div>
    {insight && insight.facts.length > 0 && (
      <dl className="mt-2.5 grid grid-cols-3 gap-2.5">
        {insight.facts.slice(0, LIMITS.facts).map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="truncate text-[11px] text-zinc-600">{f.label}</dt>
            <dd className="truncate text-[15px] font-extrabold tabular-nums tracking-[-0.01em]">{f.value}</dd>
          </div>
        ))}
      </dl>
    )}
  </section>
);

/**
 * El informe para la hoja A4, corto a propósito: arriba va lo principal, por qué cambió y qué
 * hacer; después, la predicción y los gráficos que más tienen para decir; al final, una muestra de los
 * valores raros y lo que hizo la limpieza. No vuelca tablas largas: el resto queda en MIO.
 *
 * Se arma recién al imprimir (`useImpresion` en la app de escritorio, `DashboardPage` en la web), en claro y
 * afuera de la pantalla, con el ancho de la hoja, así los gráficos se dibujan para el papel; con
 * `print-informe` en <html> (`globals.css`) se imprime él solo.
 */
export const InformeImpreso: React.FC<{ result: Result; summary: Summary; brand: Brand; where?: 'compu' | 'web' }> = ({ result, summary: s, brand, where = 'compu' }) => {
  const m = useMemo(() => buildModel(result), [result]);
  const forecast = forecastInsight(m);
  const odd = anomalyInsight(m);
  const { featured, rest } = useMemo(() => pickFeatured(chartEntries(m), LIMITS.charts), [m]);
  const charts = featured.slice(0, LIMITS.charts);
  const left = rest.length + featured.length - charts.length;

  const records = m.anomalyRecords.slice(0, LIMITS.oddRows);
  const target = String(result.targetCol ?? '');
  const columns = [...m.tableColumns.filter((c) => c === target), ...m.tableColumns.filter((c) => c !== target)].slice(0, LIMITS.oddColumns);

  const variation = result.variation;
  const why = variation?.categorias[0];
  const whyRows = why ? [...why.valores].sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia)).slice(0, LIMITS.whyRows) : [];

  const actions = result.cleaningReport?.actions;
  const cleaning = Array.isArray(actions) ? plainCleaning(actions.map(String)) : [];

  return (
    <article className="mio-informe bg-white text-zinc-950">
      {/* ── Lo que hay que saber ── */}
      <Membrete brand={brand} what="Informe de MIO" className="flex" />
      <p className="mt-7 text-sm font-bold text-pal-violet">Análisis de {s.target}</p>
      <h1 className="mt-1 text-[40px] font-extrabold leading-[1.02] tracking-[-0.04em] [overflow-wrap:anywhere]">{s.filename}</h1>
      <p className="mt-2 font-mono text-[12px] text-zinc-600">{s.facts}</p>

      {s.findings.length > 0 && (
        <section className="mt-8 break-inside-avoid">
          <Titulo kicker="En corto">Lo principal</Titulo>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {s.findings.map((f, i) => (
              <div key={f.tag} className={`rounded-mio p-4 ${i === 0 ? 'bg-pal-violet text-white' : 'bg-pal-soft-3'}`}>
                <p className="text-[11px] font-bold opacity-75">{f.tag}</p>
                {f.big && <p className="mt-1.5 text-[28px] font-extrabold leading-none tracking-[-0.03em]">{f.big}</p>}
                <p className="mt-2 text-[13px] leading-snug">{f.text}</p>
              </div>
            ))}
          </div>
          {s.changes && (
            <div className="mt-2.5 rounded-mio bg-[#f3f3f5] p-4">
              <p className="text-[11px] font-bold text-zinc-600">Desde la última vez</p>
              <p className="mt-1 text-[14px] leading-snug">{s.changes}</p>
            </div>
          )}
        </section>
      )}

      {s.why.length > 0 && (
        <section className="mt-8 break-inside-avoid">
          <Titulo kicker="El último período">Por qué cambió</Titulo>
          <p className="mt-2 text-[16px] font-bold leading-snug">{s.why[0]}</p>
          {s.why.slice(1, 3).map((line) => <p key={line} className="mt-1 text-[14px] leading-snug text-zinc-700">{line}</p>)}
          {why && variation && whyRows.length > 0 && (
            <table className="mt-3 w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-600">
                  <th scope="col" className="pb-1.5 pr-3 font-bold">{cap(why.nombre)}</th>
                  <th scope="col" className="pb-1.5 pr-3 text-right font-bold">{cap(periodNames(variation).before)}</th>
                  <th scope="col" className="pb-1.5 pr-3 text-right font-bold">{cap(periodNames(variation).after)}</th>
                  <th scope="col" className="pb-1.5 text-right font-bold">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {whyRows.map((x) => (
                  <tr key={x.valor} className="border-b border-zinc-100 last:border-0">
                    <td className="py-1.5 pr-3">{x.valor}{x.estado === 'nuevo' ? ` (${stateTags(variation).nuevo})` : x.estado === 'perdido' ? ` (${stateTags(variation).perdido})` : ''}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{cell(x.antes)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{cell(x.despues)}</td>
                    <td className="py-1.5 text-right font-bold tabular-nums">{moved(x.diferencia)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {why && why.valores.length > whyRows.length && <p className="mt-1.5 text-[11px] text-zinc-500">Los {whyRows.length} que más movieron, de {why.valores.length}.</p>}
        </section>
      )}

      {s.steps.length > 0 && (
        <section className="mt-8 break-inside-avoid">
          <Titulo kicker="Lo siguiente">Qué hacer ahora</Titulo>
          <ol className="mt-3 space-y-2.5">
            {s.steps.map((st, i) => (
              <li key={st.title} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-mio-sm bg-pal-lime text-sm font-extrabold">{i + 1}</span>
                <p className="text-[14px] leading-snug">
                  <strong className="font-bold">{st.title}.</strong> {st.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* ── Después: la predicción y los gráficos que importan (cada uno entero en su hoja) ── */}
      {(m.fChart && forecast) || charts.length > 0 ? (
        <div>
          {m.fChart && forecast && <Grafico kicker="Qué viene" title={tidy(m.fChart.metadata?.title || 'Predicción')} chart={m.fChart} insight={forecast} />}
          {charts.map((e) => <Grafico key={e.key} kicker={e.kicker} title={cap(e.title)} chart={e.chart} insight={e.insight} />)}
          {left > 0 && <p className="mt-4 text-[12px] text-zinc-500">{plural(left, 'gráfico más', 'gráficos más')} en MIO, con menos para decir.</p>}
        </div>
      ) : null}

      {records.length > 0 && columns.length > 0 && (
        <section className="mt-9 break-inside-avoid">
          <Titulo kicker="Para revisar">Registros fuera de lo normal</Titulo>
          {odd?.text && <p className="mt-2 max-w-[150mm] text-[14px] leading-snug text-zinc-700">{odd.text}</p>}
          <table className="mt-3 w-full table-fixed text-left text-[12px]">
            <thead>
              <tr className="border-b border-zinc-200 text-zinc-600">{columns.map((c) => <th key={c} scope="col" className="truncate pb-1.5 pr-3 font-bold">{c}</th>)}</tr>
            </thead>
            <tbody>
              {records.map((r, i) => (
                <tr key={i} className="border-b border-zinc-100 last:border-0">
                  {columns.map((c) => <td key={c} className="truncate py-1.5 pr-3 tabular-nums">{cell((r as Record<string, unknown>)[c])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {m.oddCount > records.length && <p className="mt-1.5 text-[11px] text-zinc-500">Una muestra de {records.length} de {m.oddCount.toLocaleString('es-AR')}. La lista entera está en MIO.</p>}
        </section>
      )}

      {cleaning.length > 0 && (
        <section className="mt-9 break-inside-avoid rounded-mio bg-[#f3f3f5] p-5">
          <p className="text-[11px] font-bold text-zinc-600">Qué hizo MIO con la planilla</p>
          <ul className="mt-2 space-y-1 text-[13px] leading-snug">
            {cleaning.slice(0, LIMITS.cleaning).map((a) => <li key={a}>{a}</li>)}
          </ul>
          {cleaning.length > LIMITS.cleaning && <p className="mt-1.5 text-[11px] text-zinc-500">Y {plural(cleaning.length - LIMITS.cleaning, 'arreglo más', 'arreglos más')}.</p>}
        </section>
      )}

      <p className="mt-10 text-[11px] text-zinc-500">
        {where === 'compu' ? 'Hecho con MIO, en esta compu: la planilla no salió de acá.' : 'Hecho con MIO.'}
      </p>
    </article>
  );
};
