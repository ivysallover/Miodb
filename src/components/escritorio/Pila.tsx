import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { extension, fileName } from './desktop';

/** De adelante para atrás; las que no entran se cuentan. */
const SHEETS = ['bg-pal-violet text-white', 'bg-pal-soft-5 text-zinc-950', 'bg-pal-soft text-zinc-950', 'bg-pal-mute text-zinc-950'];

/** Las planillas elegidas juntas, apiladas como hojas con la principal adelante: al sumar o sacar una, las de atrás se acomodan. */
export const Pila: React.FC<{ files: string[]; /** Sobre el color principal: sin la hoja de ese mismo color. */ onAccent?: boolean }> = ({ files, onAccent }) => {
  const sheets = onAccent ? SHEETS.slice(1) : SHEETS;
  return (
    <div className="relative h-[134px] w-64 shrink-0" role="img" aria-label={`${files.length} ${files.length === 1 ? 'planilla elegida' : 'planillas elegidas'}`}>
      <AnimatePresence initial={false}>
        {files.slice(0, sheets.length).map((f, i) => (
          <motion.div
            key={f}
            initial={{ opacity: 0, y: 24, scale: 1 }}
            animate={{ opacity: 1, y: (sheets.length - 1 - i) * 14, scale: 1 - i * 0.06 }}
            exit={{ opacity: 0, y: 72 }}
            transition={{ duration: 0.36, ease: [0.23, 1, 0.32, 1] }}
            style={{ zIndex: sheets.length - i }}
            className={`absolute inset-x-0 top-0 flex h-[92px] origin-top flex-col justify-between overflow-hidden rounded-mio-sm p-3.5 transition-colors duration-300 ${sheets[i]}`}
          >
            <span className="truncate text-[15px] font-extrabold tracking-[-0.01em]">{fileName(f)}</span>
            <span className="flex items-end justify-between font-mono text-[11px] font-bold uppercase">
              {extension(f)}
              {files.length > 1 && <span className="text-2xl leading-none tabular-nums">{files.length}</span>}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
