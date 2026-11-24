import React from 'react';
import { FolderOpen, Sparkles } from 'lucide-react';
import { PRIMARY, lilac, muted, soft } from './ui';

const STEPS = [
  { title: 'Abrís una planilla', text: 'CSV, Excel, JSON, Parquet o SQLite, como esté. O varias juntas.' },
  { title: 'Elegís qué entender', text: 'Ventas, cantidades, lo que sea: MIO sugiere la columna.' },
  { title: 'Queda guardada acá', text: 'Con su análisis, para volver a verla sin esperar. Si cambia, te dice qué.' },
];

/**
 * Cuando todavía no hay proyectos (en el inicio y en "Mis proyectos"): los tres pasos de lo que va a
 * pasar, y abrir una planilla o probar con el ejemplo, en lugar de una frase sola y media pantalla vacía.
 * En el inicio esos botones ya están arriba: `actions={false}` deja solo los pasos.
 */
export const SinProyectos: React.FC<{ isDark: boolean; onChoose: () => void; onExample: () => void; actions?: boolean }> = ({ isDark, onChoose, onExample, actions = true }) => (
  <div>
    <ol className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
      {STEPS.map((s, i) => (
        <li key={s.title} className={`rounded-mio-sm p-5 ${lilac(isDark)}`}>
          <span className="font-mono text-sm font-bold tabular-nums text-pal-violet">{i + 1}</span>
          <p className="mt-3 text-[17px] font-extrabold tracking-[-0.015em]">{s.title}</p>
          <p className={`mt-1.5 text-[14px] leading-relaxed ${muted(isDark)}`}>{s.text}</p>
        </li>
      ))}
    </ol>
    {actions && <div className="mt-6 flex flex-wrap gap-2.5">
      <button type="button" onClick={onChoose} className={PRIMARY}>
        <FolderOpen className="h-5 w-5" aria-hidden /> Elegir planilla
      </button>
      <button type="button" onClick={onExample} className={`${soft(isDark)} min-h-[52px] px-6 text-base`}>
        <Sparkles className="h-4 w-4" aria-hidden /> Probar con un ejemplo
      </button>
    </div>}
  </div>
);
