import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { PROJECT_STEPS } from './ayuda';
import type { View } from './Vistas';
import { FOCUS, PRIMARY, slabHover, track } from './ui';

/** El aire alrededor de lo que se señala, y entre eso y la tarjeta. */
const AIR = 6;
const GAP = 14;
const WIDTH = 400;
/** Hasta dónde se sube lo señalado: en Mac, debajo de los botones de la ventana. */
const TOP = 48;
type Box = { left: number; top: number; right: number; bottom: number };

/** El rectángulo que encierra todo lo que señala un paso (la vista en la barra y su parte de la pantalla). */
const around = (selector: string): Box | null => {
  const all = [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect());
  if (!all.length) return null;
  return { left: Math.min(...all.map((r) => r.left)), top: Math.min(...all.map((r) => r.top)), right: Math.max(...all.map((r) => r.right)), bottom: Math.max(...all.map((r) => r.bottom)) };
};

/**
 * El recorrido del primer proyecto: sobre la planilla recién abierta, señala cada vista en la barra y la va
 * abriendo, para que se vea con los datos propios qué hace (sobre todo la tabla dinámica y comparar, que no se
 * explican solas). Se avanza con los botones o las flechas; Esc o "Saltear" lo cierran. Al terminar
 * queda en Presentación, la que cuenta qué pasó.
 */
export const RecorridoProyecto: React.FC<{ onView: (v: View) => void; onEnd: () => void; isDark: boolean }> = ({ onView, onEnd, isDark }) => {
  const [i, setI] = useState(0);
  const [spot, setSpot] = useState<Box | null>(null);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight, card: 0 });
  const card = useRef<HTMLElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const step = PROJECT_STEPS[i];
  const soft = isDark ? 'text-white/80' : 'text-zinc-600';
  const last = i === PROJECT_STEPS.length - 1;
  const end = () => {
    onView('presentacion');
    onEnd();
  };

  // Abre la vista del paso y mide dónde quedó lo que se señala: la barra se acomoda (y puede deslizarse) al cambiar.
  useLayoutEffect(() => {
    if (step.view) onView(step.view);
    window.scrollTo({ top: 0, behavior: 'instant' });
    next.current?.focus({ preventScroll: true });
    document.querySelector(step.target)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // La vista puede tardar en llegar (la primera vez lee la planilla) y la ventana, cambiar de tamaño: se mide cada tanto.
    const keep = <T,>(now: T) => (before: T) => (JSON.stringify(before) === JSON.stringify(now) ? before : now);
    const measure = () => {
      // En una ventana baja la tarjeta taparía lo que señala: se sube la página hasta que entren los dos, o lo que se pueda.
      const box = around(step.target);
      const over = box && box.bottom + AIR + 2 * GAP + (card.current?.offsetHeight ?? 0) - window.innerHeight;
      if (box && over! > 0 && box.top > TOP + 1) window.scrollBy({ top: Math.min(over!, box.top - TOP), behavior: 'instant' });
      setSpot(keep(around(step.target)));
      setSize(keep({ w: window.innerWidth, h: window.innerHeight, card: card.current?.offsetHeight ?? 0 }));
    };
    measure();
    const clock = window.setInterval(measure, 200);
    return () => window.clearInterval(clock);
  }, [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, PROJECT_STEPS.length - 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const width = Math.min(WIDTH, size.w - 2 * GAP);
  const left = spot ? Math.max(GAP, Math.min(spot.left - AIR, size.w - width - GAP)) : (size.w - width) / 2;
  const top = spot ? Math.max(GAP, Math.min(spot.bottom + AIR + GAP, size.h - size.card - GAP)) : size.h / 3;

  return (
    <div className="fixed inset-0 z-50 !m-0" data-no-print>
      {/* Lo señalado queda a la luz; alrededor, un velo que deja ver la vista que se abrió. */}
      {spot && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-mio outline outline-2 outline-pal-lime transition-all duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
          style={{ left: spot.left - AIR, top: spot.top - AIR, width: spot.right - spot.left + 2 * AIR, height: spot.bottom - spot.top + 2 * AIR, boxShadow: '0 0 0 9999px rgb(var(--pal-ink) / 0.45)' }}
        />
      )}
      <section
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="proyecto-titulo"
        className={`absolute rounded-mio p-6 shadow-[0_24px_60px_-12px_rgb(var(--pal-ink)/0.45)] transition-all duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${isDark ? 'bg-pal-night text-white' : 'bg-white text-zinc-950'}`}
        style={{ left, top, width }}
      >
        <div className="flex items-center justify-between">
          <span className={`text-xs font-bold tabular-nums ${soft}`}>{i + 1} de {PROJECT_STEPS.length}</span>
          <button type="button" onClick={end} className={`rounded-mio-sm px-2 py-1 text-sm font-bold cursor-pointer ${FOCUS} ${soft} ${slabHover(isDark)}`}>Saltear</button>
        </div>
        <h2 id="proyecto-titulo" className="mt-3 text-2xl font-extrabold leading-[1.1] tracking-[-0.03em]">{step.title}</h2>
        <p className={`mt-2 text-[15px] leading-relaxed ${soft}`} aria-live="polite">{step.text}</p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="flex gap-1.5" aria-hidden>
            {PROJECT_STEPS.map((s, n) => <span key={s.title} className={`h-1.5 rounded-full transition-all duration-200 ${n === i ? `w-6 ${isDark ? 'bg-pal-lime' : 'bg-pal-violet'}` : `w-1.5 ${track(isDark)}`}`} />)}
          </div>
          <div className="flex items-center gap-1.5">
            {i > 0 && (
              <button type="button" onClick={() => setI(i - 1)} aria-label="Paso anterior" className={`rounded-mio-sm p-3 cursor-pointer ${FOCUS} ${slabHover(isDark)}`}>
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
            )}
            <button ref={next} type="button" onClick={() => (last ? end() : setI(i + 1))} className={`${PRIMARY} !min-h-[44px] !px-5 !text-sm`}>
              {last ? <>Listo <Check className="h-4 w-4" aria-hidden /></> : <>Siguiente <ArrowRight className="h-4 w-4" aria-hidden /></>}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
