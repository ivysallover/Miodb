import React, { useState } from 'react';
import { Info, ChevronDown, ChevronUp } from 'lucide-react';

export interface ChartLegendExplainerProps {
  whatItDoes: string;
  whatItShows: string;
  actionHint?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}

/** Ya se leyó una vez: las próximas arrancan plegadas (se abren tocando el título). */
const READ = 'mio_leyo_como_leer';
const wasRead = () => {
  try {
    return localStorage.getItem(READ) === '1';
  } catch {
    return false;
  }
};
const markRead = () => {
  try {
    localStorage.setItem(READ, '1');
  } catch {
    /* sin lugar para recordarlo */
  }
};

/**
 * Cómo leer un gráfico: todo el título es el botón que pliega, los colores salen de la paleta y, después de
 * leerlo una vez, arranca plegado.
 */
export const ChartLegendExplainer: React.FC<ChartLegendExplainerProps> = ({ whatItDoes, whatItShows, actionHint, collapsible = false, defaultOpen = true }) => {
  const [isOpen, setIsOpen] = useState(() => (collapsible && wasRead() ? false : defaultOpen));
  const title = (
    <span className="flex items-center gap-2">
      <Info className="h-4 w-4 text-pal-violet dark:text-pal-lavender" aria-hidden />
      <span className="text-[13px] font-bold">Cómo leer este gráfico</span>
    </span>
  );
  return (
    <div className="mt-4 rounded-mio-sm bg-[rgb(var(--pal-well))] p-3 text-xs dark:bg-white/[0.05] sm:p-4">
      {collapsible ? (
        <button
          type="button"
          onClick={() => {
            if (isOpen) markRead();
            setIsOpen(!isOpen);
          }}
          aria-expanded={isOpen}
          className="-m-1 flex min-h-[40px] w-[calc(100%+0.5rem)] items-center justify-between gap-2 rounded-mio-sm px-1 text-left cursor-pointer"
        >
          {title}
          {isOpen ? <ChevronUp className="h-4 w-4 opacity-70" aria-hidden /> : <ChevronDown className="h-4 w-4 opacity-70" aria-hidden />}
        </button>
      ) : title}
      {isOpen && (
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
          <div className="rounded-mio-sm bg-white p-3.5 dark:bg-pal-surface-dark">
            <span className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">Para qué sirve</span>
            <p className="text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300">{whatItDoes}</p>
          </div>
          <div className="rounded-mio-sm bg-white p-3.5 dark:bg-pal-surface-dark">
            <span className="mb-1 block text-xs font-bold text-zinc-600 dark:text-zinc-400">Cómo se lee</span>
            <p className="text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300">{whatItShows}</p>
          </div>
          {actionHint && (
            <div className="rounded-mio-sm bg-pal-soft p-3.5 dark:bg-pal-night-2 md:col-span-2">
              <span className="mb-1 block text-xs font-bold text-pal-violet-deep dark:text-pal-lime">Qué mirar</span>
              <p className="text-[13px] font-medium leading-relaxed text-zinc-900 dark:text-white">{actionHint}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
