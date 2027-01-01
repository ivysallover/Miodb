import React, { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Minus, Plus } from 'lucide-react';
import { FOCUS, muted } from '../escritorio/ui';
import { TAMANOS, acomodar, medidas, type Tamano } from './acomodar';

/**
 * Cómo se acomodan las tarjetas, en un solo lugar para todas las vistas. Cada tarjeta dice su ancho cómodo en
 * doceavos (`data-ancho`, el `span` de `Block`) y `Bento` arma las filas con lo que entra. En una pantalla más
 * grande no entran más: crecen parejo la tarjeta, su letra y su gráfico, así no quedan ni estiradas ni apretadas.
 * El tamaño (− y +) cambia cuántas van por fila.
 */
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

/** `fijo`: una fila de cifras, que no cambia con − y + (son para los gráficos). */
export const Bento: React.FC<{ children: React.ReactNode; className?: string; fijo?: boolean }> = ({ children, className = 'gap-2.5 sm:gap-3', fijo }) => {
  const box = useRef<HTMLDivElement>(null);
  const elegido = useTamano();
  const tamano = fijo ? 'normal' : elegido;
  const fit = useRef<() => void>(() => undefined);
  fit.current = () => {
    const el = box.current;
    if (!el?.clientWidth) return;
    const cards = [...el.children] as HTMLElement[];
    const spans = cards.map((c) => (c.dataset.ancho === 'todo' ? Infinity : Number(c.dataset.ancho || 12)));
    const m = medidas(tamano, el.clientWidth);
    el.style.setProperty('--mio-alto', `${m.alto}px`);
    acomodar(spans.map((s) => s * m.doceavo), el.clientWidth, parseFloat(getComputedStyle(el).columnGap) || 0, spans.map(m.minimo)).forEach((w, i) => {
      cards[i].style.width = `${w}px`;
      cards[i].toggleAttribute('data-sola', w === el.clientWidth);
    });
  };
  // Al dibujar, al cambiar el ancho de la ventana y cuando una tarjeta aparece o se va. Se empieza a mirar antes de
  // pintar: un `Bento` adentro de otro recién sabe su ancho cuando el de afuera se acomodó.
  useLayoutEffect(() => {
    fit.current();
  });
  useLayoutEffect(() => {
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
    <div ref={box} className={`mio-bento mio-aparece flex flex-wrap ${className}`}>
      {children}
    </div>
  );
};

/** − y +: tarjetas más chicas (entran más por fila) o más grandes (menos). En una ventana angosta van de a una y no hay qué elegir. */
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
