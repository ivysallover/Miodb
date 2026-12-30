import React, { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Minus, Plus } from 'lucide-react';
import { FOCUS, muted } from '../escritorio/ui';
import { APRETAR, acomodar } from './acomodar';

/**
 * Cómo se acomodan las tarjetas, en un solo lugar para todas las vistas. Cada tarjeta dice su ancho cómodo en
 * doceavos (`data-ancho`, el `span` de `Block`) y `Bento` arma las filas con lo que entra: en una ventana ancha
 * suben tarjetas de abajo en lugar de estirarse las de arriba. El tamaño (− y +) cambia cuánto mide un doceavo.
 */
export const TAMANOS = ['chico', 'normal', 'grande'] as const;
export type Tamano = (typeof TAMANOS)[number];
const DOCEAVO: Record<Tamano, number> = { chico: 46, normal: 80, grande: 144 };
/** Lo más angosta que puede quedar, para que se lea: una de texto y una con un gráfico (de 7 doceavos para arriba). */
const LEIBLE = { texto: 230, grafico: 380 };
/** El alto mínimo de un gráfico. */
const ALTO: Record<Tamano, number> = { chico: 300, normal: 360, grande: 540 };

const KEY = 'mio_tamano_tarjetas';
const saved = (): Tamano => {
  try {
    const v = localStorage.getItem(KEY) as Tamano;
    return TAMANOS.includes(v) ? v : 'normal';
  } catch {
    return 'normal';
  }
};
let current = saved();
const listeners = new Set<() => void>();
const choose = (t: Tamano) => {
  current = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* sin lugar para recordarlo: vale hasta cerrar */
  }
  listeners.forEach((l) => l());
};
const useTamano = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );

export const Bento: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = 'gap-2.5 sm:gap-3' }) => {
  const box = useRef<HTMLDivElement>(null);
  const tamano = useTamano();
  const fit = useRef<() => void>(() => undefined);
  fit.current = () => {
    const el = box.current;
    if (!el?.clientWidth) return;
    const cards = [...el.children] as HTMLElement[];
    const spans = cards.map((c) => (c.dataset.ancho === 'todo' ? Infinity : Number(c.dataset.ancho || 12)));
    const floor = spans.map((s) => Math.min(s < 7 ? LEIBLE.texto : LEIBLE.grafico, s * DOCEAVO.normal * APRETAR));
    acomodar(spans.map((s) => s * DOCEAVO[tamano]), el.clientWidth, parseFloat(getComputedStyle(el).columnGap) || 0, floor).forEach((w, i) => {
      cards[i].style.width = `${w}px`;
    });
  };
  // Al dibujar, al cambiar el ancho de la ventana y cuando una tarjeta aparece o se va.
  useLayoutEffect(() => {
    fit.current();
  });
  useEffect(() => {
    const again = () => fit.current();
    const size = new ResizeObserver(again);
    const cards = new MutationObserver(again);
    size.observe(box.current!);
    cards.observe(box.current!, { childList: true });
    return () => {
      size.disconnect();
      cards.disconnect();
    };
  }, []);
  return (
    <div ref={box} data-tamano={tamano} className={`mio-bento flex flex-wrap ${className}`} style={{ ['--mio-alto' as string]: `${ALTO[tamano]}px` }}>
      {children}
    </div>
  );
};

/** − y +: tarjetas más chicas (entran más por fila) o más grandes. En una ventana angosta van de a una y no hay qué elegir. */
export const ElegirTamano: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const at = TAMANOS.indexOf(useTamano());
  const step = (by: number, label: string, Icon: typeof Plus) => {
    const next = TAMANOS[at + by];
    return (
      <button
        type="button"
        aria-label={label}
        title={next ? label : `${label}: ya es el máximo`}
        aria-disabled={!next}
        onClick={() => next && choose(next)}
        className={`flex h-10 w-10 items-center justify-center rounded-mio-sm transition-colors duration-150 ${FOCUS} ${next ? `cursor-pointer ${isDark ? 'hover:bg-white/10' : 'hover:bg-[rgb(var(--pal-well))]'}` : 'cursor-default opacity-30'}`}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </button>
    );
  };
  return (
    <div role="group" aria-label="Tamaño de las tarjetas" className="hidden items-center lg:flex" data-no-print>
      {step(-1, 'Tarjetas más chicas', Minus)}
      <span className={`hidden w-14 text-center text-sm font-bold capitalize 2xl:block ${muted(isDark)}`} aria-live="polite">{TAMANOS[at]}</span>
      {step(1, 'Tarjetas más grandes', Plus)}
    </div>
  );
};
