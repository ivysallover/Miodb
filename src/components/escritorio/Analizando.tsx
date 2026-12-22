import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { Profundidad } from './Profundidad';
import { TITLE, slab, soft, track } from './ui';
import { STAGES, num, type Progress, type Reason } from './desktop';

const WHY: Record<Reason, string> = {
  motor: 'Este proyecto se calculó con una versión anterior de MIO y la planilla cambió: lo calculo de nuevo con las correcciones; los números pueden cambiar.',
  archivo: 'La planilla cambió desde la última vez. La analizo de nuevo y después te digo qué cambió.',
  base: 'De una base no se guardan filas: la consulto de nuevo, la analizo y después te digo qué cambió desde la última vez.',
};

const elapsed = (since: number) => Math.max(0, Math.floor((Date.now() - since) / 1000));

/**
 * Mientras se abre y analiza una planilla: el MIO bot trabajando, las etapas que ya pasaron, la que
 * está corriendo (con cuánto lleva, si el motor lo sabe), el tiempo desde que empezó y cancelar
 * (también con Esc). Si es un proyecto guardado, por qué se vuelve a analizar. El tiempo cuenta desde
 * `since`: si se fue a otra pantalla y se vuelve, sigue donde iba.
 */
export const Analizando: React.FC<{ name: string; progress: Progress | null; since: number; reason?: Reason | null; isDark: boolean; onCancel: () => void }> = ({ name, progress, since, reason, isDark, onCancel }) => {
  const [seconds, setSeconds] = useState(() => elapsed(since));
  useEffect(() => {
    setSeconds(elapsed(since));
    const id = window.setInterval(() => setSeconds(elapsed(since)), 1000);
    return () => window.clearInterval(id);
  }, [since]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const current = progress ? STAGES.findIndex((s) => s.id === progress.etapa) : 0;
  return (
    <section className={`grid min-h-[min(560px,75vh)] grid-cols-1 items-center gap-10 rounded-mio p-8 sm:p-12 lg:grid-cols-[auto_1fr] ${slab(isDark)}`} aria-live="polite">
      <Profundidad isDark={isDark}>
        <MioPet2D mood="trabajando" size={200} showShadow={false} animated />
      </Profundidad>
      <div className="min-w-0">
        <h1 className={`min-w-0 ${TITLE}`}>
          Analizando
          {/* El nombre en su propio renglón y cortado con puntos suspensivos, no partido a mitad de palabra. */}
          <span className="block truncate" title={name}>{name}</span>
        </h1>
        {reason && <p className="mt-4 max-w-xl text-[15px] leading-relaxed opacity-75">{WHY[reason]}</p>}
        <ol className="mt-7 space-y-2.5">
          {STAGES.map((s, i) => {
            const done = i < current;
            const now = i === current;
            const share = now && progress?.avance != null ? progress.avance : null;
            return (
              <li key={s.id} className={`flex items-center gap-3 text-[15px] transition-colors duration-200 ${done ? 'opacity-60' : now ? 'font-bold' : 'opacity-35'}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${done ? 'bg-pal-violet text-white' : now ? 'bg-pal-lime text-zinc-950' : track(isDark)}`} aria-hidden>
                  {done && <Check className="h-3 w-3" />}
                </span>
                <span>{s.label}</span>
                {share != null && <span className={`font-mono text-[13px] tabular-nums ${isDark ? 'text-pal-lime' : 'text-pal-violet-text'}`}>{num(share * 100)} %</span>}
              </li>
            );
          })}
        </ol>
        {progress?.etapa === 'leyendo' && progress.avance != null && (
          <div className={`mt-5 h-1.5 max-w-md overflow-hidden rounded-full ${track(isDark)}`} role="progressbar" aria-valuenow={Math.round(progress.avance * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full rounded-full transition-[width] duration-300 ease-out ${isDark ? 'bg-pal-lime' : 'bg-pal-violet'}`} style={{ width: `${progress.avance * 100}%` }} />
          </div>
        )}
        <div className="mt-7 flex items-center gap-4">
          <button type="button" onClick={onCancel} className={soft(isDark)}>
            <X className="h-4 w-4" aria-hidden /> Cancelar
          </button>
          <p className="font-mono text-sm tabular-nums opacity-60">{seconds} s · Esc</p>
        </div>
      </div>
    </section>
  );
};
