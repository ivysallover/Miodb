import React, { useState } from 'react';
import { useMioStore } from '@/utils/useMioStore';
import { Reveal } from '@/components/ui/Reveal';
import { resumenPorQue, usePorQue } from '@/hooks/usePorQue';

/**
 * The third step of the method, after the flight: MIO explains the number, then you decide. Two blocks
 * side by side; the right one is what the app itself says about the sample sales (`/ejemplo`): why the
 * last month changed, split the way you choose. Every figure comes from the engine (`usePorQue`).
 */
export const DecisionDOM: React.FC = () => {
  const isDark = useMioStore((s) => s.theme) === 'dark';
  const v = usePorQue();
  const [pick, setPick] = useState(0);
  const r = v && resumenPorQue(v, 4);
  const group = r?.grupos[Math.min(pick, r.grupos.length - 1)];

  return (
    <section aria-label="Decisión: MIO explica el número y decidís vos" className="relative z-10 w-full select-none pb-24 pt-10 sm:pb-32">
      <div className="mx-auto w-full max-w-[1440px] px-6 sm:px-10 lg:px-16">
        <Reveal>
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
            <div className={`flex flex-col justify-end gap-10 rounded-mio p-8 sm:p-10 lg:col-span-5 xl:p-12 ${isDark ? 'bg-[#2a1766] text-white' : 'bg-[#e4dcff] text-zinc-950'}`}>
              <div>
                <h2 className="text-4xl font-extrabold leading-[1.0] tracking-[-0.045em] sm:text-5xl xl:text-6xl" style={{ textWrap: 'balance' }}>
                  Después decidís vos.
                </h2>
                <p className={`mt-5 max-w-xl text-base leading-relaxed sm:text-lg ${isDark ? 'text-white/80' : 'text-zinc-700'}`}>
                  MIO te dice qué factores pesaron en cada número.
                </p>
              </div>
            </div>

            <div className="min-h-[34rem] rounded-mio bg-[#0b0914] p-8 text-white sm:p-10 lg:col-span-7 xl:p-12">
              {r && group && (
                <>
                  <div className="flex items-end justify-between gap-6">
                    <h3 className="text-2xl font-extrabold leading-tight tracking-[-0.03em] sm:text-3xl">¿Por qué {r.subio ? 'subió' : 'bajó'} {r.despues}?</h3>
                    <span className="whitespace-nowrap font-extrabold leading-none tracking-[-0.05em] text-[#bdf559] text-6xl tabular-nums sm:text-7xl">
                      {r.cambio}
                      <span className="text-[0.42em] tracking-normal"> %</span>
                    </span>
                  </div>
                  <div role="group" aria-label="Abrir el cambio por" className="mt-6 flex flex-wrap gap-2">
                    {r.grupos.map((g, i) => (
                      <button
                        key={g.nombre}
                        type="button"
                        aria-pressed={g === group}
                        onClick={() => setPick(i)}
                        className={`min-h-[44px] rounded-mio-sm px-4 text-sm font-bold transition-colors duration-200 cursor-pointer ${g === group ? 'bg-[#7647eb] text-white' : 'bg-white/10 text-white/80 hover:bg-white/[0.16]'}`}
                      >
                        Por {g.nombre.toLowerCase()}
                      </button>
                    ))}
                  </div>

                  <div className="mt-8 space-y-6">
                    {group.filas.map((f, i) => (
                      <div key={i}>
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="min-w-0 text-sm font-semibold text-white/70">{f.valor}</span>
                          <span className="whitespace-nowrap text-2xl font-extrabold tabular-nums tracking-[-0.03em] sm:text-3xl">{f.diferencia}</span>
                        </div>
                        <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full origin-left rounded-full bg-[#7647eb] transition-transform duration-200 ease-out"
                            style={{ transform: `scaleX(${Math.max(0.02, f.parte).toFixed(3)})` }}
                          />
                        </div>
                        <p className="mt-1.5 font-mono text-[11px] text-white/55">En {r.antes}: {f.antes}</p>
                      </div>
                    ))}
                  </div>

                  <p className="mt-8 font-mono text-[11px] leading-relaxed text-white/55">
                    Ventas de muestra, analizadas con MIO. Contra {r.antes}.
                  </p>
                </>
              )}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};

export default DecisionDOM;
