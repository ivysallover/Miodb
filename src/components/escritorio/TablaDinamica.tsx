import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, FileSpreadsheet, Loader2, RefreshCcw, Sheet } from 'lucide-react';
import { Bento } from '@/components/dashboard/Bento';
import { Block, H2 } from '@/components/dashboard/blocks';
import { compact, desktop, num, type Calc, type Fields, type Period, type PivotRequest, type PivotTable } from './desktop';
import { Hueco, Leyendo, enFrase, groupable, numeric, telling, useCampos } from './Selector';
import { Grafico } from '@panel/components/charts/Grafico';
import { pct, pretty } from '@panel/components/charts/plainText';
import { Cifra } from './Cifra';
import { useDeslizar } from './useDeslizar';
import { muted, soft, surface, tool } from './ui';

const CALCS: { id: Calc; label: string; word: string }[] = [
  { id: 'suma', label: 'la suma', word: 'Suma' },
  { id: 'promedio', label: 'el promedio', word: 'Promedio' },
  { id: 'maximo', label: 'el máximo', word: 'Máximo' },
  { id: 'minimo', label: 'el mínimo', word: 'Mínimo' },
];
const PERIODS: { id: Period; label: string }[] = [
  { id: 'dia', label: 'día' },
  { id: 'semana', label: 'semana' },
  { id: 'mes', label: 'mes' },
  { id: 'trimestre', label: 'trimestre' },
  { id: 'anio', label: 'año' },
];
/** Cuántos grupos entran en el gráfico de arriba, y cuántas líneas. */
const CHART_BARS = 15;
const CHART_LINES = 6;

const cell = (v: number | null, decimals: number) => (v == null ? '–' : num(v, decimals));

/** Lo que se ve al entrar: por mes si hay fechas (si no, por la primera categoría) de lo que se está analizando. */
export const firstPivot = (fields: Fields, target?: string | null): PivotRequest | null => {
  const groups = fields.columnas.filter(groupable);
  const rows = groups.find((f) => f.desde) ?? groups.find((f) => !numeric(f)) ?? groups[0];
  if (!rows) return null;
  const numbers = fields.columnas.filter(numeric);
  const value = numbers.find((f) => f.nombre === target) ?? numbers[0];
  return { filas: rows.nombre, columnas: '', valor: value?.nombre ?? '', calculo: 'suma', periodo: 'mes' };
};

/** Preguntas armadas con las columnas de esta planilla: para empezar tocando una, sin saber qué es una tabla dinámica. */
export const ideas = (fields: Fields, target?: string | null): { label: string; request: PivotRequest }[] => {
  const base = firstPivot(fields, target);
  if (!base) return [];
  const date = fields.columnas.find((f) => f.desde)?.nombre;
  const all = fields.columnas.filter((f) => !f.desde && !numeric(f) && (f.valores?.length ?? 0) >= 2);
  const [first, second] = [...all.filter(telling), ...all.filter((f) => !telling(f))].map((f) => f.nombre);
  const what = base.valor ? pretty(base.valor) : 'Cantidad de filas';
  const ask = (label: string, patch: Partial<PivotRequest>) => ({ label: label.charAt(0).toUpperCase() + label.slice(1), request: { ...base, columnas: '', ...patch } });
  return [
    ...(date ? [ask(`${what} por mes`, { filas: date })] : []),
    ...(first ? [ask(`${what} por ${enFrase(first)}`, { filas: first })] : []),
    ...(first && date ? [ask(`${what} por ${enFrase(first)}, mes a mes`, { filas: date, columnas: first })] : []),
    ...(first && second ? [ask(`${what} por ${enFrase(first)} y ${enFrase(second)}`, { filas: first, columnas: second })] : []),
    ...(first && base.valor ? [ask(`Cuántas filas hay por ${enFrase(first)}`, { filas: first, valor: '' })] : []),
  ];
};

/** Lo que dice la tabla, en una frase: el grupo que más tiene (o el del mínimo) y cuánto es del total. */
export const finding = (t: PivotTable, calc: Calc): string | null => {
  const rows = t.etiquetas_filas.map((name, r) => ({ name, v: t.total_filas[r] })).filter((r): r is { name: string; v: number } => r.v != null && r.name !== 'Otros');
  if (rows.length < 2) return null;
  if (t.valor && calc === 'minimo') {
    const low = rows.reduce((a, b) => (b.v < a.v ? b : a));
    return `El mínimo está en ${low.name}: ${compact(low.v)}.`;
  }
  const top = rows.reduce((a, b) => (b.v > a.v ? b : a));
  if (t.valor && calc === 'maximo') return `El máximo está en ${top.name}: ${compact(top.v)}.`;
  if (t.valor && calc === 'promedio') return `El promedio más alto es el de ${top.name}: ${compact(top.v)}.`;
  // La parte del total solo se dice si todo suma para el mismo lado.
  const share = t.total && rows.every((r) => r.v >= 0) ? `, el ${pct((top.v / t.total) * 100)} % del total` : '';
  return `Lo más alto es ${top.name}: ${compact(top.v)}${share}.`;
};

/** Lo que dibuja el gráfico de arriba: en el tiempo, líneas (una por columna, si hay); si no, los grupos más grandes en barras. */
const chartOf = (t: PivotTable, what: string) => {
  const hasCols = t.etiquetas_columnas.length > 0;
  if (t.dias_filas) {
    const lines = hasCols ? t.etiquetas_columnas.slice(0, CHART_LINES) : [what];
    const source = t.dias_filas.map((d, r) => Object.fromEntries([['fecha', d], ...lines.map((name, k) => [name, hasCols ? t.celdas[r][k] : t.total_filas[r]])]));
    return { chartId: 'tabla_tiempo', metadata: { title: what, sourceMetric: what }, layoutDirectives: { chartType: 'LineChart', xAxisType: 'time', yAxisType: 'value' }, dataset: { dimensions: ['fecha', ...lines], source } };
  }
  const source = t.etiquetas_filas.map((name, r) => ({ [t.filas]: name, [what]: t.total_filas[r] })).filter((r) => r[what] != null && r[t.filas] !== 'Otros');
  const biggest = [...source].sort((a, b) => Number(b[what]) - Number(a[what])).slice(0, CHART_BARS);
  return { chartId: 'tabla_grupos', metadata: { title: what }, layoutDirectives: { chartType: 'HorizontalBar', xAxisType: 'value', yAxisType: 'category' }, dataset: { dimensions: [t.filas, what], source: biggest } };
};

/**
 * Cruzar los datos sin salir de MIO: qué va en las filas, qué en las columnas y qué se calcula. Las
 * fechas se agrupan por el período que se elija. Se puede ordenar tocando un encabezado y guardar en
 * Excel o CSV. Se calcula en el motor (`explore::pivot`), con todas las filas.
 */
export const TablaDinamica: React.FC<{
  request: PivotRequest | null;
  onRequest: (r: PivotRequest) => void;
  target?: string | null;
  /** Cambia cuando cambia lo que se está mirando (el filtro). */
  version: string;
  isDark: boolean;
  onExport: (r: PivotRequest, format: 'xlsx' | 'csv') => void;
}> = ({ request, onRequest, target, version, isDark, onExport }) => {
  const { fields, error: fieldsError } = useCampos();
  const [table, setTable] = useState<PivotTable | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** Por qué columna se ordena (`-1`, el total), y para dónde; sin elegir, como viene. */
  const [sort, setSort] = useState<{ by: number; up: boolean } | null>(null);
  const turn = useRef(0);

  const known = (name: string) => !name || !!fields?.columnas.some((f) => f.nombre === name);
  const req = useMemo(() => {
    if (!fields) return null;
    return request && known(request.filas) && known(request.columnas) && known(request.valor) ? request : firstPivot(fields, target);
  }, [fields, request, target]);

  useEffect(() => {
    if (!req) return;
    const id = ++turn.current;
    setLoading(true);
    desktop.pivot(req).then(
      (t) => {
        if (id !== turn.current) return;
        setTable(t);
        setError(null);
        setSort(null);
        setLoading(false);
      },
      (e) => {
        if (id !== turn.current) return;
        setError(String(e?.message || e));
        setLoading(false);
      },
    );
  }, [req, version]);

  const order = useMemo(() => {
    const rows = table ? table.etiquetas_filas.map((_, r) => r) : [];
    if (!table || !sort) return rows;
    const at = (r: number) => (sort.by < 0 ? table.total_filas[r] : table.celdas[r][sort.by]) ?? -Infinity;
    return rows.sort((a, b) => (sort.up ? at(a) - at(b) : at(b) - at(a)));
  }, [table, sort]);

  const body = useDeslizar(order);

  const what = !req || !req.valor ? 'Cantidad de filas' : `${(CALCS.find((c) => c.id === req.calculo) ?? CALCS[0]).word} de ${enFrase(req.valor)}`;
  // Se arma una vez por tabla: un gráfico nuevo en cada dibujo se volvería a animar con cada toque.
  const chart = useMemo(() => (table ? chartOf(table, what) : null), [table]);

  if (fieldsError) return <p className={`rounded-mio p-6 ${surface(isDark)}`}>{fieldsError}</p>;
  if (!fields) return <Leyendo isDark={isDark} />;
  if (loading && !table && !error) return <Leyendo isDark={isDark} />;
  if (!req) return <p className={`rounded-mio p-6 ${surface(isDark)}`}>Esta planilla no tiene fechas ni columnas con pocos valores para agrupar.</p>;

  const set = (patch: Partial<PivotRequest>) => onRequest({ ...req, ...patch });
  const groups = fields.columnas.filter(groupable).map((f) => ({ id: f.nombre, label: enFrase(f.nombre) }));
  const questions = ideas(fields, target);
  const asked = JSON.stringify(req);
  const dates = fields.columnas.filter((f) => f.desde).map((f) => f.nombre);
  const period = PERIODS.find((p) => p.id === req.periodo) ?? PERIODS[2];

  const by = (name: string) => (dates.includes(name) ? period.label : enFrase(name));
  const title = `${what} por ${by(req.filas)}${req.columnas ? ` y ${by(req.columnas)}` : ''}`;
  const said = table && finding(table, req.calculo);
  // Con decimales solo si hacen falta: en números de miles, los centavos tapan lo que importa (en Excel y CSV van enteros).
  const every = table ? [...table.total_filas, ...table.celdas.flat()].filter((v): v is number => v != null) : [];
  const decimals = every.some((v) => !Number.isInteger(v)) && Math.max(...every.map(Math.abs)) < 1000 ? 2 : 0;
  const biggest = Math.max(1e-9, ...(table ? table.celdas.flat().map((v) => Math.abs(v ?? 0)) : [0]));
  const line = 'whitespace-nowrap px-3 py-2 text-right tabular-nums';
  const head = isDark ? 'bg-pal-surface-dark' : 'bg-white';
  const toggle = (by: number) => setSort((s) => (s?.by === by ? (s.up ? null : { by, up: true }) : { by, up: false }));
  const arrow = (by: number) => (sort?.by === by ? (sort.up ? <ArrowUp className="h-3 w-3" aria-hidden /> : <ArrowDown className="h-3 w-3" aria-hidden />) : <ArrowUpDown className="h-3 w-3 opacity-35" aria-hidden />);
  /** Al lado de una fecha, cómo se junta: "fecha, cada mes". */
  const cada = (name: string) => dates.includes(name) && (
    <>
      <span>cada</span>
      <Hueco label="Cómo se juntan las fechas" value={req.periodo} options={PERIODS} dark={isDark} onChange={(periodo) => set({ periodo })} />
    </>
  );
  const ariaSort = (by: number) => (sort?.by === by ? (sort.up ? 'ascending' : 'descending') : undefined);

  return (
    <Bento>
      <Block span={12} wide tone="white" isDark={isDark} signal="frase">
        {/* La tabla se arma como una frase: se lee qué va a mostrar y se cambia tocando cada palabra. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5 text-xl tracking-[-0.02em] sm:text-2xl">
          <span>Mostrame</span>
          {req.valor && <Hueco label="Cómo se calcula" value={req.calculo} options={CALCS} dark={isDark} onChange={(calculo) => set({ calculo })} />}
          {req.valor && <span>de</span>}
          <Hueco label="Qué se mira" value={req.valor} options={[{ id: '', label: 'cuántas filas hay' }, ...fields.columnas.filter(numeric).map((f) => ({ id: f.nombre, label: enFrase(f.nombre) }))]} dark={isDark} onChange={(valor) => set({ valor })} />
          <span>por</span>
          <Hueco label="Una fila por cada…" value={req.filas} options={groups} dark={isDark} onChange={(filas) => set({ filas, columnas: filas === req.columnas ? '' : req.columnas })} />
          {cada(req.filas)}
          {req.columnas && <span>y</span>}
          <Hueco quiet={!req.columnas} label="Una columna por cada…" value={req.columnas} shown={req.columnas ? undefined : 'cruzar con otra'} options={[{ id: '', label: 'sin cruzar' }, ...groups.filter((g) => g.id !== req.filas)]} dark={isDark} onChange={(columnas) => set({ columnas })} />
          {cada(req.columnas)}
        </div>
        {questions.length > 1 && (
          <div className="mt-6">
            <p className={`text-sm font-bold ${muted(isDark)}`}>O empezá por una pregunta</p>
            <div className="-ml-1 mt-2 flex flex-wrap gap-1.5">
              {questions.map((q) => {
                const on = JSON.stringify(q.request) === asked;
                return <button key={q.label} type="button" aria-pressed={on} onClick={() => onRequest(q.request)} className={`${tool(isDark, on)} ${on ? '' : isDark ? 'bg-white/[0.06]' : 'bg-[rgb(var(--pal-well))]'}`}>{q.label}</button>;
              })}
            </div>
          </div>
        )}
      </Block>

      {error && <Block span={12} wide tone="mute" isDark={isDark}><p className="text-lg font-bold" role="alert">{error}</p></Block>}

      {table && !error && (
        <>
          {table.etiquetas_filas.length >= 2 && (
            <Block span={9} tone="white" kicker={title} isDark={isDark} className={`min-h-[28rem] transition-opacity duration-150 ${loading ? 'opacity-60' : ''}`}>
              <h3 className={H2}>{said ?? `${title}.`}</h3>
              <div className="relative mt-3 min-h-0 flex-1">
                <div className="absolute inset-0">
                  <Grafico id={`${req.filas}-${req.columnas}-${req.periodo}`} payload={chart as never} height="fill" />
                </div>
              </div>
            </Block>
          )}
          <Block span={6} wide={table.etiquetas_columnas.length > 3} tone="white" isDark={isDark} className={`transition-opacity duration-150 ${loading ? 'opacity-60' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-lg font-extrabold tracking-[-0.02em]">{title}{loading && <Loader2 className="h-4 w-4 animate-spin" aria-label="Calculando" />}</p>
                <p className={`mt-0.5 text-sm ${muted(isDark)}`}>Tocá un encabezado para ordenar{table.etiquetas_columnas.length > 0 ? '. Más color, número más grande' : ''}.</p>
              </div>
              <span className="flex flex-wrap gap-2" data-no-print>
                {req.columnas && <button type="button" onClick={() => set({ filas: req.columnas, columnas: req.filas })} className={`${soft(isDark)} min-h-[40px] px-4`} title="Las filas pasan a ser columnas y las columnas, filas"><RefreshCcw className="h-4 w-4" aria-hidden /> Dar vuelta</button>}
                <button type="button" onClick={() => onExport(req, 'xlsx')} className={`${soft(isDark)} min-h-[40px] px-4`}><FileSpreadsheet className="h-4 w-4" aria-hidden /> Excel</button>
                <button type="button" onClick={() => onExport(req, 'csv')} className={`${soft(isDark)} min-h-[40px] px-4`}><Sheet className="h-4 w-4" aria-hidden /> CSV</button>
              </span>
            </div>
            <div className="mt-4 max-h-[70vh] overflow-auto">
              <table className={`w-full border-separate border-spacing-0 text-sm ${isDark ? '[--cabezal:var(--pal-surface-dark)]' : '[--cabezal:var(--mio-tarjeta)]'}`}>
                <thead className="mio-cabezal">
                  <tr>
                    <th scope="col" className="sticky left-0 top-0 z-20 px-3 py-2 text-left font-bold">{pretty(req.filas)}</th>
                    {table.etiquetas_columnas.map((c, k) => (
                      <th key={c} scope="col" aria-sort={ariaSort(k)} className="sticky top-0 z-10 p-0 font-bold">
                        <button type="button" onClick={() => toggle(k)} className="ml-auto flex items-center gap-1 whitespace-nowrap px-3 py-2 cursor-pointer">{arrow(k)}{c}</button>
                      </th>
                    ))}
                    <th scope="col" aria-sort={ariaSort(-1)} className="sticky top-0 z-10 p-0 font-extrabold">
                      <button type="button" onClick={() => toggle(-1)} className="ml-auto flex items-center gap-1 px-3 py-2 cursor-pointer">{arrow(-1)}Total</button>
                    </th>
                  </tr>
                </thead>
                <tbody ref={body}>
                  {order.map((r) => (
                    <tr key={table.etiquetas_filas[r]} data-id={table.etiquetas_filas[r]} className={head}>
                      <th scope="row" className={`sticky left-0 z-10 max-w-[16rem] truncate px-3 py-2 text-left font-semibold ${head}`} title={table.etiquetas_filas[r]}>{table.etiquetas_filas[r]}</th>
                      {table.celdas[r].map((v, k) => (
                        <td key={k} className={`${line} rounded-[6px]`} style={v == null ? undefined : { background: `rgb(var(--pal-violet) / ${(0.04 + (Math.abs(v) / biggest) * 0.3).toFixed(3)})` }}>{cell(v, decimals)}</td>
                      ))}
                      <td className={`${line} font-extrabold`}>{cell(table.total_filas[r], decimals)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="mio-cabezal">
                  <tr>
                    <th scope="row" className="sticky bottom-0 left-0 z-20 px-3 py-2 text-left font-extrabold">Total</th>
                    {table.total_columnas.map((v, k) => <td key={k} className={`${line} sticky bottom-0 font-extrabold`}>{cell(v, decimals)}</td>)}
                    <td className={`${line} sticky bottom-0 font-extrabold`}>{table.total == null ? '–' : <Cifra value={table.total} decimals={decimals} />}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {(table.otras_filas > 0 || table.otras_columnas > 0) && (
              <p className={`mt-3 text-[13px] ${muted(isDark)}`}>
                En "Otros" se juntan {[table.otras_filas > 0 && `${num(table.otras_filas)} filas`, table.otras_columnas > 0 && `${num(table.otras_columnas)} columnas`].filter(Boolean).join(' y ')} de esta tabla: las que menos pesan.
              </p>
            )}
          </Block>
        </>
      )}
    </Bento>
  );
};
