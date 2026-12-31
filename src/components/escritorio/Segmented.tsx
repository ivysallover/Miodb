import React from 'react';
import { ActivePill } from './ActivePill';
import { FOCUS, rail } from './ui';

/**
 * Elegir una opción entre pocas (tema, tamaño, movimiento…): un riel con la marca violeta que se
 * desliza hasta la elegida. `onChange` recibe también el clic (el tema se abre desde ahí).
 */
export function Segmented<T extends string | number>({ label, group, value, options, isDark, onChange, bare = false, nowrap = false, tight = false }: {
  label: string;
  /** Nombre único de este control, para que la marca se deslice solo dentro de él. */
  group: string;
  value: T;
  options: { id: T; label: string; icon?: React.FC<{ className?: string }> }[];
  isDark: boolean;
  onChange: (v: T, e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Sin riel propio: cuando ya va dentro de una barra, para no poner una caja dentro de otra. */
  bare?: boolean;
  /** En una sola línea (quien lo contiene lo deja deslizar de costado). */
  nowrap?: boolean;
  /** Con la ventana angosta, más apretado y sin íconos: para que entren todas las opciones. */
  tight?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex ${nowrap ? 'flex-nowrap' : 'flex-wrap'} gap-1 ${bare ? 'rounded-mio-sm' : rail(isDark)}`}>
      {options.map(({ id, label: text, icon: Icon }) => (
        <button
          key={String(id)}
          type="button"
          role="radio"
          data-opcion={id}
          aria-checked={value === id}
          onClick={(e) => onChange(id, e)}
          className={`relative isolate inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-mio-sm ${tight ? 'px-2.5 xl:px-4' : 'px-4'} text-sm font-bold transition-colors duration-150 cursor-pointer ${FOCUS} ${value === id ? 'text-white' : isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-white'}`}
        >
          {value === id && <ActivePill group={group} />}
          {Icon && <Icon className={`h-4 w-4 ${tight ? 'max-xl:hidden' : ''}`} aria-hidden />}
          {text}
        </button>
      ))}
    </div>
  );
}
