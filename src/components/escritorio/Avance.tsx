import React from 'react';
import { STAGES, type Progress } from './desktop';
import { track } from './ui';

const fillOf = (isDark: boolean) => (isDark ? 'bg-pal-lime' : 'bg-pal-violet');

/** Cuánto va de algo que tarda (0 a 1); `null` si no se sabe: se mueve sin decir un porcentaje. */
export const Barra: React.FC<{ value: number | null; label: string; isDark: boolean; className?: string }> = ({ value, label, isDark, className = '' }) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value == null ? undefined : Math.round(value * 100)} className={`h-1.5 overflow-hidden rounded-full ${track(isDark)} ${className}`}>
    {value == null
      ? <div className={`mio-loading-bar h-full w-1/3 rounded-full ${fillOf(isDark)}`} />
      : <div className={`h-full origin-left rounded-full transition-transform duration-300 ease-out ${fillOf(isDark)}`} style={{ transform: `scaleX(${value})` }} />}
  </div>
);

/** El análisis, un tramo por etapa: los que pasaron, llenos; el que corre, con cuánto lleva (o moviéndose, si no se sabe). */
export const Etapas: React.FC<{ progress: Progress | null; isDark: boolean }> = ({ progress, isDark }) => {
  const at = progress ? STAGES.findIndex((s) => s.id === progress.etapa) : 0;
  return (
    <div className="flex max-w-md gap-1.5" aria-hidden>
      {STAGES.map((s, i) => <Barra key={s.id} className="flex-1" value={i < at ? 1 : i > at ? 0 : progress?.avance ?? null} label={s.label} isDark={isDark} />)}
    </div>
  );
};
