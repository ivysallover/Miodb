import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { STEPS } from './ayuda';
import { Lado } from './Lado';
import { Velo } from './Velo';
import { FOCUS, PRIMARY, slab, slabHover, slabText, track } from './ui';

/**
 * El recorrido de la primera vez (y cuando se pide desde la guía): los pasos de `ayuda.ts`, uno por
 * vez, y al final el ejemplo que trae la app. Se avanza con los botones o las flechas; Esc o
 * "Saltear" lo cierran y queda como visto.
 */
export const Recorrido: React.FC<{ isDark: boolean; onEnd: () => void; onExample: () => void }> = ({ isDark, onEnd, onExample }) => {
  const [i, setI] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const last = i === STEPS.length - 1;
  const step = STEPS[i];

  useEffect(() => {
    next.current?.focus();
  }, [i]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onEnd();
      else if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, STEPS.length - 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onEnd]);

  return (
    <Velo className="items-center p-6">
      <section role="dialog" aria-modal="true" aria-labelledby="recorrido-titulo" className={`grid w-full max-w-3xl grid-cols-1 overflow-hidden rounded-mio sm:grid-cols-[240px_1fr] ${slab(isDark)}`}>
        <div className="flex items-center justify-center bg-pal-violet p-8">
          <MioPet2D key={i} mood={step.mood} size={160} showShadow={false} animated />
        </div>
        <div className="flex min-h-[340px] flex-col p-7 sm:p-9">
          <div className="flex items-center justify-between">
            <span className={`font-mono text-[11px] font-bold ${slabText(isDark)}`}>{i + 1} de {STEPS.length}</span>
            <button type="button" onClick={onEnd} className={`rounded-mio-sm px-2 py-1 text-sm font-bold cursor-pointer ${FOCUS} ${slabText(isDark)} ${slabHover(isDark)}`}>Saltear</button>
          </div>
          <Lado id={i} at={i} className="mio-entra mt-6" aria-live="polite">
            <h2 id="recorrido-titulo" className="text-3xl font-extrabold leading-[1.05] tracking-[-0.035em]">{step.title}</h2>
            <p className={`mt-3 text-base leading-relaxed ${slabText(isDark)}`}>{step.text}</p>
          </Lado>
          <div className="mt-auto flex items-center justify-between gap-3 pt-8">
            <div className="flex gap-1.5" aria-hidden>
              {STEPS.map((s, n) => <span key={s.title} className={`h-1.5 rounded-full transition-all duration-200 ${n === i ? 'w-6 bg-pal-violet' : `w-1.5 ${track(isDark)}`}`} />)}
            </div>
            <div className="flex items-center gap-2">
              {i > 0 && (
                <button type="button" onClick={() => setI(i - 1)} aria-label="Paso anterior" className={`rounded-mio-sm p-3 cursor-pointer ${FOCUS} ${slabHover(isDark)}`}>
                  <ArrowLeft className="h-5 w-5" aria-hidden />
                </button>
              )}
              {last ? (
                // Al terminar, lo más útil es verlo andar: el ejemplo que trae la app.
                <button ref={next} type="button" onClick={() => { onEnd(); onExample(); }} className={PRIMARY}>
                  <Sparkles className="h-5 w-5" aria-hidden /> Probar con un ejemplo
                </button>
              ) : (
                <button ref={next} type="button" onClick={() => setI(i + 1)} className={PRIMARY}>
                  Siguiente <ArrowRight className="h-5 w-5" aria-hidden />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </Velo>
  );
};
