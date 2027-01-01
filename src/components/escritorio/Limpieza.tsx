import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Loader2, RotateCcw } from 'lucide-react';
import { plainCleaning } from '@/components/dashboard/limpieza';
import { columnsIn, pretty } from '@panel/components/charts/plainText';
import { desktop, num, type CleaningFix, type CleaningReview } from './desktop';
import { Cifra } from './Cifra';
import { Leyendo } from './Selector';
import { HEADING, PAD, PRIMARY, TITLE, field, muted, slab, slabText, soft, surface } from './ui';

const amount = (x: number) => num(x, Number.isInteger(x) ? 0 : 2);
const rowsText = (k: number) => `${num(k)} ${k === 1 ? 'fila' : 'filas'}`;
const cellsText = (k: number) => (k === 1 ? 'Una celda' : `${num(k)} celdas`);

/** Qué dice el botón de cada arreglo: lo hecho se deshace; lo que MIO dejó como estaba (`iguales`), se puede sacar. */
const verb = (f: CleaningFix) => (f.tipo === 'iguales' ? `${f.hecho ? 'Dejar' : 'Sacar'}${f.cuantas === 1 ? 'la' : 'las'}` : f.hecho ? 'Deshacer' : 'Volver a hacerlo');

/** Qué es cada arreglo, en palabras. Lo que no se pudo leer como número no se deshace: se corrige en la planilla. */
const says = (f: CleaningFix) =>
  f.tipo === 'ilegibles'
    ? `${cellsText(f.cuantas)} de "${pretty(f.columna ?? '')}" no ${f.cuantas === 1 ? 'es un número: la tomé como vacía' : 'son números: las tomé como vacías'}.`
    : plainCleaning([f.texto]).map(columnsIn).join(' ');

/** Cuánto movería el total poner un arreglo al revés: "Si lo deshacés, el total sube 1.500 (a 13.200)". */
export const effect = (f: CleaningFix, now: number | null): string | null => {
  const other = f.al_reves?.total;
  if (other == null || now == null) return null;
  const change = other - now;
  const when = f.tipo === 'iguales' ? `Si ${f.cuantas === 1 ? 'la' : 'las'} ${f.hecho ? 'dejás' : 'sacás'}` : f.hecho ? 'Si lo deshacés' : 'Si lo volvés a hacer';
  if (Math.abs(change) < 0.005) return `${when}, el total no cambia.`;
  return `${when}, el total ${change > 0 ? 'sube' : 'baja'} ${amount(Math.abs(change))} (queda en ${amount(other)}).`;
};

/** La diferencia entre el archivo y lo que suma MIO, dicha en una frase. */
export const difference = (v: CleaningReview): string => {
  const [file, now] = [v.archivo.total, v.ahora.total];
  const fewer = v.archivo.filas - v.ahora.filas;
  const rows = fewer > 0 ? `, con ${rowsText(fewer)} menos` : '';
  if (file == null || now == null) return fewer > 0 ? `Quedan ${rowsText(v.ahora.filas)} de las ${num(v.archivo.filas)} del archivo.` : 'Están todas las filas del archivo.';
  const change = now - file;
  if (Math.abs(change) < 0.005) return `MIO suma lo mismo que el archivo${rows}.`;
  return `MIO suma ${amount(Math.abs(change))} ${change < 0 ? 'menos' : 'más'} que el archivo tal cual${rows}.`;
};

/** "Café → cafe": al deshacer, la flecha se da vuelta y queda el dato como estaba en la planilla. */
const Ejemplo: React.FC<{ text: string; undone: boolean }> = ({ text, undone }) => {
  const [was, now] = text.split(' → ');
  if (now == null) return <>{text}</>;
  return (
    <>
      <span className={`transition-[font-weight,color] duration-300 ${undone ? 'font-bold text-pal-violet dark:text-pal-lime' : ''}`}>{was}</span>{' '}
      <span className={`inline-block transition-transform duration-300 ${undone ? 'rotate-180' : ''}`}>→</span>{' '}
      <span className="mio-tachado" data-si={undone}>{now}</span>
    </>
  );
};

const Arreglo: React.FC<{ fix: CleaningFix; now: number | null; busy: boolean; isDark: boolean; onToggle: () => void }> = ({ fix, now, busy, isDark, onToggle }) => {
  const touched = fix.tipo === 'iguales' ? fix.hecho : !fix.hecho;
  const undone = touched && fix.tipo !== 'iguales';
  const moves = effect(fix, now);
  return (
    <li className={`flex flex-col gap-3 rounded-mio-sm p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 ${isDark ? 'bg-white/[0.05]' : 'bg-[rgb(var(--pal-well))]'}`}>
      <div className="min-w-0">
        <p className="text-[15px] font-bold leading-snug [overflow-wrap:anywhere]">
          {touched && <span className="mio-aparece mr-2 inline-block rounded-mio-sm bg-pal-violet px-2 py-0.5 text-xs font-bold text-white">{fix.tipo !== 'iguales' ? 'Deshecho' : fix.cuantas === 1 ? 'Sacada' : 'Sacadas'}</span>}
          <span className="mio-tachado" data-si={undone}>{says(fix)}</span>
        </p>
        {fix.ejemplos.length > 0 && <p className={`mt-1 text-[13px] [overflow-wrap:anywhere] ${muted(isDark)}`}>{fix.ejemplos.map((e, i) => <React.Fragment key={e}>{i > 0 && ' · '}<Ejemplo text={e} undone={undone} /></React.Fragment>)}</p>}
        {moves && <p className={`mt-1 text-[13px] tabular-nums ${muted(isDark)}`}>{moves}</p>}
        {fix.tipo === 'ilegibles' && <p className={`mt-1 text-[13px] ${muted(isDark)}`}>{fix.cuantas === 1 ? 'Si va en el total, corregila' : 'Si van en el total, corregilas'} en la planilla y volvé a abrirla.</p>}
      </div>
      {fix.tipo !== 'ilegibles' && (
        <button type="button" onClick={onToggle} disabled={busy} className={`shrink-0 self-start !px-4 sm:self-auto ${soft(isDark)} ${isDark ? '' : '!bg-white hover:!bg-pal-soft'}`}>{verb(fix)}</button>
      )}
    </li>
  );
};

/**
 * Revisá la limpieza: cada arreglo que hizo MIO, cuántas filas toca y cuánto mueve el total, con el total del
 * archivo tal cual al lado del de MIO. Cada arreglo se puede deshacer; nada cambia en el análisis hasta "Usar así".
 * `target`: la columna que se está analizando (si todavía ninguna, la que MIO sugiere, y se puede cambiar).
 */
export const Limpieza: React.FC<{ target?: string | null; busy: boolean; isDark: boolean; onApply: (changes: string[]) => void; onNext: () => void }> = ({ target, busy, isDark, onApply, onNext }) => {
  const [review, setReview] = useState<CleaningReview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  /** Lo que usa hoy el análisis, para saber si hay algo sin aplicar. */
  const [applied, setApplied] = useState<string[]>([]);
  const asked = useRef(0);

  const look = async (changes: string[] | null, column: string | null) => {
    const id = ++asked.current;
    setLoading(true);
    setError(null);
    try {
      const next = await desktop.reviewCleaning(changes, column);
      if (id !== asked.current) return;
      setReview(next);
      if (!changes) setApplied(next.cambios);
    } catch (e) {
      if (id === asked.current) setError(String((e as Error)?.message || e));
    } finally {
      if (id === asked.current) setLoading(false);
    }
  };
  useEffect(() => {
    look(null, target ?? null);
    // Al salir, lo que conteste tarde ya no se muestra.
    return () => {
      asked.current++;
    };
  }, [target]);

  const [moving, still] = useMemo(() => {
    const all = review?.arreglos ?? [];
    const matters = (f: CleaningFix) => f.al_reves != null || f.tipo === 'ilegibles';
    return [all.filter(matters), all.filter((f) => !matters(f))];
  }, [review]);

  if (error && !review) return <p role="alert" className={`rounded-mio ${PAD.normal} text-sm font-bold ${surface(isDark)}`}>{error}</p>;
  if (!review) return <Leyendo isDark={isDark}>Sumando de nuevo con cada arreglo…</Leyendo>;

  const { cambios } = review;
  const dirty = cambios.length !== applied.length || cambios.some((c) => !applied.includes(c));
  const toggle = (id: string) => look(cambios.includes(id) ? cambios.filter((c) => c !== id) : [...cambios, id], review.columna);
  const others = plainCleaning(review.otros).map(columnsIn);
  const list = (fixes: CleaningFix[]) => (
    <ul className="mt-5 space-y-2">
      {fixes.map((f) => <Arreglo key={f.id} fix={f} now={review.ahora.total} busy={loading || busy} isDark={isDark} onToggle={() => toggle(f.id)} />)}
    </ul>
  );
  const figure = (label: string, side: CleaningReview['ahora'], main = false) => (
    <div className={`min-w-0 rounded-mio-sm p-4 sm:p-5 ${main ? 'bg-pal-violet text-white' : isDark ? 'bg-white/[0.07]' : 'bg-[rgb(var(--pal-well))]'}`}>
      <p className="text-[13px] font-bold">{label}</p>
      {side.total != null && <p className="mt-1 text-2xl font-extrabold tabular-nums tracking-[-0.03em] [overflow-wrap:anywhere] sm:text-3xl"><Cifra value={side.total} decimals={Number.isInteger(side.total) ? 0 : 2} /></p>}
      <p className={`mt-1 text-[13px] ${main ? 'text-white/90' : muted(isDark)}`}><Cifra value={side.filas} /> {side.filas === 1 ? 'fila' : 'filas'}</p>
    </div>
  );

  // En una ventana ancha el resumen y las listas van uno al lado del otro, para verlo todo sin renglones larguísimos.
  const lists = (moving.length > 0 ? 1 : 0) + (still.length + others.length > 0 ? 1 : 0);
  return (
    <div className={`mio-aparece grid grid-cols-1 items-start gap-2.5 sm:gap-3 ${['', 'min-[1800px]:grid-cols-2', 'xl:grid-cols-2 min-[1800px]:grid-cols-3'][lists]}`}>
      <section className={`rounded-mio ${PAD.normal} ${slab(isDark)} ${lists === 2 ? 'xl:col-span-2 min-[1800px]:col-span-1' : ''}`}>
        <div className={`grid gap-6 lg:grid-cols-2 lg:items-end lg:gap-10 ${lists > 0 ? 'min-[1800px]:grid-cols-1' : ''}`}>
          <div className="min-w-0">
            <h2 className={TITLE}>Revisá la limpieza.</h2>
            <p className={`mt-4 max-w-xl text-base leading-relaxed ${slabText(isDark)}`} aria-live="polite">
              {difference(review)} {moving.length > 0 ? 'Mirá por qué y, si algo no va, deshacelo.' : review.arreglos.length > 0 ? 'Ningún arreglo cambia el total.' : 'No hubo nada que arreglar.'}
            </p>
            {!target && review.columnas.length > 1 && (
              <label className="mt-4 flex flex-wrap items-center gap-3 text-sm font-bold">
                El total de
                <select value={review.columna ?? ''} disabled={loading} onChange={(e) => look(cambios, e.target.value)} className={`${field(isDark)} max-w-full cursor-pointer`}>
                  {review.columnas.map((c) => <option key={c} value={c}>{pretty(c)}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5" aria-busy={loading}>
            {figure(review.columna ? `${pretty(review.columna)} en el archivo` : 'En el archivo', review.archivo)}
            {figure('Lo que suma MIO', review.ahora, true)}
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {dirty ? (
            <button type="button" onClick={() => onApply(cambios)} disabled={loading || busy} className={PRIMARY}>
              {busy || loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />} Usar así
            </button>
          ) : (
            <button type="button" onClick={onNext} disabled={busy} className={PRIMARY}>Está bien, seguir <ArrowRight className="h-5 w-5" aria-hidden /></button>
          )}
          {cambios.length > 0 && (
            <button type="button" onClick={() => look([], review.columna)} disabled={loading || busy} className={soft(isDark)}>
              <RotateCcw className="h-4 w-4" aria-hidden /> Como lo hace MIO
            </button>
          )}
        </div>
        {error && <p role="alert" className="mt-4 text-sm font-bold">{error}</p>}
      </section>

      {moving.length > 0 && (
        <section className={`rounded-mio ${PAD.compact} ${surface(isDark)}`}>
          <h3 className={HEADING}>Cambian el total</h3>
          {list(moving)}
        </section>
      )}
      {still.length + others.length > 0 && (
        <section className={`rounded-mio ${PAD.compact} ${surface(isDark)}`}>
          <h3 className={HEADING}>No cambian el total</h3>
          {still.length > 0 && list(still)}
          {others.length > 0 && (
            <details className="mt-5 text-sm">
              <summary className="cursor-pointer font-bold">Cómo leí la planilla ({others.length})</summary>
              <ul className={`mt-3 space-y-2 leading-relaxed ${muted(isDark)}`}>
                {others.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </details>
          )}
        </section>
      )}
    </div>
  );
};
