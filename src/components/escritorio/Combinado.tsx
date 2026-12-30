import React, { useState } from 'react';
import { ChevronDown, CircleSlash, Layers, Link2, SlidersHorizontal } from 'lucide-react';
import { num, type CombineStep } from './desktop';
import { FOCUS, HEADING, lilac, muted, soft } from './ui';

/** "a, b y c" */
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`);
const pct = (x: number) => (x >= 0.995 ? 'todas las filas' : `el ${num(x * 100)} % de las filas`);

/** Un paso, en palabras. */
const say = (s: CombineStep): { icon: React.FC<{ className?: string }>; title: string; text: string } => {
  switch (s.tipo) {
    case 'apilado':
      return {
        icon: Layers,
        title: `Apilé ${list(s.archivos)}`,
        text: `${s.renombradas?.length ? `Son el mismo reporte, aunque cambian columnas: tomé ${list(s.renombradas.map((r) => `"${r.de}" de ${r.archivo} como "${r.a}"`))}. ` : 'Tienen las mismas columnas: '}Quedaron ${num(s.filas)} filas, una debajo de la otra. La columna "archivo" dice de dónde salió cada una.`,
      };
    case 'cruzado':
      return {
        icon: Link2,
        title: `Crucé ${s.archivo} por ${s.clave === s.clave_otra ? s.clave : `${s.clave} = ${s.clave_otra}`}`,
        text: `Encontró su pareja ${pct(s.encontradas)}${s.encontradas < 0.995 ? '; el resto queda con esas columnas vacías, sin perder filas' : ''}. Sumé ${list(s.columnas.map((c) => `"${c}"`))}.`,
      };
    case 'omitido':
      return { icon: CircleSlash, title: `No uní ${s.archivo}`, text: s.motivo };
  }
};

/** En una línea, lo que se hizo: "2 apiladas · 2 cruzadas · 1 sin unir". */
const brief = (steps: CombineStep[]) => {
  const stacked = steps.reduce((n, s) => n + (s.tipo === 'apilado' ? s.archivos.length : 0), 0);
  const crossed = steps.filter((s) => s.tipo === 'cruzado').length;
  const left = steps.filter((s) => s.tipo === 'omitido').length;
  return [stacked && `${stacked} apiladas`, crossed && `${crossed} ${crossed === 1 ? 'cruzada' : 'cruzadas'}`, left && `${left} sin unir`].filter(Boolean).join(' · ');
};

/**
 * Cómo se unieron las planillas: cerrado, una línea con lo que se hizo; abierto, cada paso en palabras,
 * con lo que no se pudo unir y por qué. Si quedó una planilla afuera arranca abierto, para que se vea.
 */
export const Combinado: React.FC<{ steps: CombineStep[]; isDark: boolean; onChange: () => void }> = ({ steps, isDark, onChange }) => {
  const [open, setOpen] = useState(() => steps.some((s) => s.tipo === 'omitido'));
  return (
    <section className={`rounded-mio p-1.5 ${lilac(isDark)}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="union-pasos"
          className={`flex min-h-[52px] min-w-0 items-center gap-3 rounded-mio-sm px-4 text-left transition-colors duration-150 cursor-pointer ${FOCUS} ${isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-white/60'}`}
        >
          <ChevronDown className={`h-5 w-5 shrink-0 transition-transform duration-200 ${open ? '' : '-rotate-90'}`} aria-hidden />
          <span className={`${HEADING} !text-lg sm:!text-xl`}>Cómo uní las planillas</span>
          <span className={`truncate text-sm ${muted(isDark)}`}>{brief(steps)}</span>
        </button>
        <button type="button" onClick={onChange} className={`${soft(isDark)} min-h-[52px]`} data-no-print>
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Cambiar la unión
        </button>
      </div>
      {open && (
        <ul id="union-pasos" className="grid grid-cols-1 gap-x-10 gap-y-5 px-4 pb-4 pt-4 md:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
          {steps.map((s, i) => {
            const { icon: Icon, title, text } = say(s);
            return (
              <li key={i} className="flex gap-3.5">
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-mio-sm ${s.tipo === 'omitido' ? (isDark ? 'bg-white/10' : 'bg-white') : 'bg-pal-violet text-white'}`}>
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[16px] font-bold [overflow-wrap:anywhere]">{title}</span>
                  <span className={`mt-1 block text-[14px] leading-relaxed ${muted(isDark)}`}>{text}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
