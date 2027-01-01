import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronsUpDown, Download, Pencil, FileSpreadsheet, FileText, Link2, Loader2, Mail, Presentation, Sheet } from 'lucide-react';
import type { ExportFormat } from './useSaving';
import { CambiarColumna, moveFocus } from './Columnas';
import { Etapas } from './Avance';
import { Renombrar } from './Renombrar';
import { FOCUS, PAD, TITLE, action, glass, lilac, muted, slabHover, soft, surface } from './ui';
import { STAGES, num, size, type Choosing, type Opened, type Progress, type Result } from './desktop';

type Format = ExportFormat | 'pdf';
const FORMATS: { id: Format; label: string; hint: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'pdf', label: 'PDF', hint: 'Una página con lo principal, para leer o imprimir', icon: FileText },
  { id: 'mail', label: 'Mail', hint: 'Un resumen para pegar en un mail', icon: Mail },
  { id: 'xlsx', label: 'Excel', hint: 'La planilla limpia, para seguir trabajando', icon: FileSpreadsheet },
  { id: 'csv', label: 'CSV', hint: 'La planilla limpia, en texto', icon: Sheet },
];
const LAST = 'mio_ultimo_formato';
const lastFormat = (): Format | null => {
  try {
    const v = localStorage.getItem(LAST);
    return FORMATS.some((f) => f.id === v) ? (v as Format) : null;
  } catch {
    return null;
  }
};

/**
 * Un solo botón para llevarse el análisis, que abre los formatos; el último que se usó va primero. Se
 * cierra con Esc o tocando afuera, y se recorre con las flechas.
 */
const Exportar: React.FC<{ isDark: boolean; busy: boolean; exporting: ExportFormat | null; onPdf: () => void; onExport: (format: ExportFormat) => void }> = ({ isDark, busy, exporting, onPdf, onExport }) => {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState(lastFormat);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const order = last ? [...FORMATS.filter((f) => f.id === last), ...FORMATS.filter((f) => f.id !== last)] : FORMATS;

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close(false);
    document.addEventListener('pointerdown', outside);
    box.current?.querySelector<HTMLElement>('[data-opcion]')?.focus();
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const pick = (id: Format) => {
    close();
    setLast(id);
    try {
      localStorage.setItem(LAST, id);
    } catch {
      /* sin lugar para recordarlo: el orden queda el de siempre */
    }
    if (id === 'pdf') onPdf();
    else onExport(id);
  };

  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        e.stopPropagation();
        close();
      }}
    >
      <button
        ref={trigger}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        disabled={busy || exporting !== null}
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="menu"
        className={action(isDark)}
      >
        {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
        {exporting ? 'Exportando…' : 'Exportar'}
        <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Exportar" onKeyDown={moveFocus} className={`absolute left-0 top-full z-40 sm:left-auto sm:right-0 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-mio p-2 ${glass(isDark)}`}>
          {order.map(({ id, label, hint, icon: Icon }) => (
            <button key={id} type="button" role="menuitem" data-opcion onClick={() => pick(id)} className={`flex min-h-[52px] w-full items-center gap-3 rounded-mio-sm px-3 text-left transition-colors duration-150 cursor-pointer ${FOCUS} ${slabHover(isDark)}`}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0">
                <span className="block text-sm font-bold">{label}{id === last && <span className={`ml-2 text-xs font-bold ${muted(isDark)}`}>el último que usaste</span>}</span>
                <span className={`block text-xs ${muted(isDark)}`}>{hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Lo que se analizó y cómo se leyó; a la derecha, la hoja (en un Excel con varias) y lo que se
 * analiza, para cambiarlos. Abajo, en una sola fila y a la misma altura: presentarlo, compartirlo,
 * y exportarlo (un botón con los cuatro formatos). Abrir otra planilla está en el menú.
 */
export const ResultHeader: React.FC<{
  result: Result;
  opened: Opened;
  busy: boolean;
  /** Por dónde va el nuevo análisis, mientras corre. */
  progress: Progress | null;
  isDark: boolean;
  /** Cancelar lo que se está volviendo a analizar (queda lo de antes). */
  onCancel: () => void;
  onExport: (format: ExportFormat) => void;
  /** Abrir el paso previo al PDF. */
  onPdf: () => void;
  /** Abrir "Compartir": un enlace para mirar el análisis en la web. */
  onShare: () => void;
  /** Una idea por pantalla, para una reunión. */
  onPresent: () => void;
  /** Lo que se está exportando, mientras tanto. */
  exporting: ExportFormat | null;
  onAnalyze: (column: string) => void;
  /** Abrir otra hoja del mismo Excel (o tabla de la misma base). */
  onSheet: (hoja: string) => void;
  /** "Hoja" en un Excel, "Tabla" en una base. */
  partLabel: string;
  /** Ponerle un nombre propio al proyecto (vacío: vuelve el del archivo). */
  onRename: (titulo: string) => void;
}> = ({ result, opened, busy, progress, isDark, onCancel, onExport, onPdf, onShare, onPresent, exporting, onAnalyze, onSheet, partLabel, onRename }) => {
  const [renaming, setRenaming] = useState(false);
  const file = String((opened.analisis as { filename?: string })?.filename || result.filename);
  const p = result.profile;
  const base = opened.base;
  const facts = [
    base ? 'consultada a la base recién' : size(opened.bytes),
    `${num(p.nRows)} filas`,
    `${p.nCols} columnas`,
    `calidad ${p.qualityScore}/100`,
    opened.filas_titulo > 0 ? `${opened.filas_titulo} filas de título salteadas` : null,
    opened.guardado ? 'abierto de lo guardado' : `analizada en ${num(opened.segundos, 1)} s`,
  ].filter(Boolean);
  return (
    <section className={`rounded-mio ${PAD.compact} ${surface(isDark)}`}>
      {/* Ancha: el nombre, lo que se analiza y los botones seguidos, en un renglón. Mediana: los botones abajo.
          Angosta: el nombre más chico y lo demás en un renglón, para que la cabecera no se coma la ventana. */}
      <div className="flex flex-wrap items-center gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-x-5 lg:gap-y-6 2xl:flex 2xl:flex-nowrap 2xl:items-center 2xl:gap-x-8">
        <div className="mb-3 w-full min-w-0 lg:mb-0 2xl:w-auto">
          {renaming ? (
            <Renombrar value={opened.titulo ?? ''} placeholder={file} onSave={onRename} onDone={() => setRenaming(false)} isDark={isDark} className={`${TITLE} -ml-2 py-0.5`} />
          ) : (
            <div className="group/nombre flex items-start gap-2">
              <h1 className={`${TITLE} min-w-0 [overflow-wrap:anywhere] max-lg:!text-[1.75rem]`}>{result.filename}</h1>
              {opened.proyecto && (
                <button
                  type="button"
                  onClick={() => setRenaming(true)}
                  aria-label="Renombrar el proyecto"
                  title="Ponerle otro nombre (el archivo no cambia)"
                  className={`mt-1 shrink-0 rounded-mio-sm p-2 opacity-40 transition-opacity duration-150 group-hover/nombre:opacity-100 focus-visible:opacity-100 cursor-pointer ${FOCUS} ${isDark ? 'hover:bg-white/10' : 'hover:bg-[rgb(var(--pal-well))]'}`}
                  data-no-print
                >
                  <Pencil className="h-5 w-5" aria-hidden />
                </button>
              )}
            </div>
          )}
          {opened.titulo && <p className={`mt-1 text-sm font-bold ${muted(isDark)} [overflow-wrap:anywhere]`}>{file}</p>}
          <p className={`mt-2 font-mono text-[12px] ${muted(isDark)}`}>{facts.join(' · ')}</p>
          {/* De una base: si se trajo solo una parte, decirlo antes que cualquier número. */}
          {base?.cortada && (
            <p className="mt-3 max-w-3xl text-sm font-bold text-pal-violet">
              Son las primeras {num(base.tope)} filas: la base tiene más. Para mirar todo, filtrá o agrupá en una consulta, o subí el tope en la conexión.
            </p>
          )}
          {base?.avisos.map((a) => <p key={a} className={`mt-2 max-w-3xl text-sm ${muted(isDark)}`}>{a}</p>)}
          {busy && (
            <div className="mio-aparece mt-3 space-y-2">
              <p className="flex flex-wrap items-center gap-x-3 text-sm font-bold text-pal-violet" aria-live="polite">
                Volviendo a analizar: {(STAGES.find((s) => s.id === progress?.etapa)?.label ?? 'Empezando').replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase())}…
                <button type="button" onClick={onCancel} className={`rounded-mio-sm underline underline-offset-4 cursor-pointer ${FOCUS}`}>Cancelar</button>
              </p>
              <Etapas progress={progress} isDark={isDark} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-stretch gap-2 lg:gap-2.5 2xl:shrink-0 2xl:flex-nowrap" data-senal="columna" data-no-print>
          {opened.hojas.length > 1 && (
            // El selector del sistema, invisible encima del bloque: se ve como el de la columna y se usa igual que siempre.
            <label className={`relative flex min-h-[52px] min-w-[9rem] items-center justify-between gap-4 rounded-mio-sm px-4 py-1 cursor-pointer lg:min-h-[68px] lg:min-w-[11rem] lg:py-3 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pal-violet ${lilac(isDark)} ${busy ? 'opacity-60' : ''}`}>
              <span className="min-w-0">
                <span className={`block text-xs font-bold ${muted(isDark)}`}>{partLabel}</span>
                <span className="block max-w-[12rem] truncate text-lg font-extrabold tracking-[-0.01em]">{opened.hoja}</span>
              </span>
              <ChevronsUpDown className="h-5 w-5 shrink-0 opacity-70" aria-hidden />
              <select value={opened.hoja ?? ''} disabled={busy} onChange={(e) => onSheet(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
                {opened.hojas.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
          )}
          <CambiarColumna result={result} isDark={isDark} busy={busy} onAnalyze={onAnalyze} />
        </div>
        {/* Llevárselo: presentarlo, compartirlo, el informe y la planilla limpia (y unida) para seguir trabajando. */}
        <div className="flex flex-wrap items-center gap-2 max-lg:[&_button]:px-3.5 lg:col-span-2 2xl:shrink-0 2xl:flex-nowrap" data-no-print>
          <button type="button" onClick={onPresent} disabled={busy} className={action(isDark, true)} title="Una idea por pantalla, para una reunión (flechas para moverse, Esc para salir)">
            <Presentation className="h-4 w-4" aria-hidden /> Presentar
          </button>
          <button type="button" onClick={onShare} disabled={busy} className={action(isDark)}>
            <Link2 className="h-4 w-4" aria-hidden /> Compartir
          </button>
          <Exportar isDark={isDark} busy={busy} exporting={exporting} onPdf={onPdf} onExport={onExport} />
        </div>
      </div>
    </section>
  );
};

/**
 * La misma cabecera antes de analizar (vista general, elegir qué analizar, tabla, comparar): el nombre y
 * cómo se leyó, para que la planilla abierta se vea igual en todas las fases. A la derecha, volver.
 */
export const FileHeader: React.FC<{ choosing: Choosing; isDark: boolean; onBack: () => void }> = ({ choosing, isDark, onBack }) => {
  const facts = [
    choosing.base ? 'consultada a la base recién' : size(choosing.bytes),
    `${num(choosing.filas)} filas`,
    `${choosing.n_columnas} columnas`,
    `calidad ${choosing.calidad}/100`,
    choosing.filas_titulo > 0 ? `${choosing.filas_titulo} filas de título salteadas` : null,
    choosing.hoja ? `hoja ${choosing.hoja}` : null,
  ].filter(Boolean);
  return (
    <section className={`flex flex-col gap-5 rounded-mio ${PAD.compact} lg:flex-row lg:items-center lg:gap-8 ${surface(isDark)}`}>
      <div className="min-w-0">
        <h1 className={`${TITLE} [overflow-wrap:anywhere]`}>{choosing.nombre}</h1>
        <p className={`mt-2 font-mono text-[12px] ${muted(isDark)}`}>{facts.join(' · ')}</p>
      </div>
      <button type="button" onClick={onBack} className={`${soft(isDark)} shrink-0 self-start lg:self-auto`} data-no-print>
        <ArrowLeft className="h-4 w-4" aria-hidden /> Volver
      </button>
    </section>
  );
};
