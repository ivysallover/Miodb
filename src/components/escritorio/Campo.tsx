import React, { useEffect, useId } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { TriangleAlert } from 'lucide-react';
import type { Mal } from './campos';
import { field } from './ui';

/** Por qué un campo está mal: se abre debajo de él y se va al corregirlo. */
export const Motivo: React.FC<{ id?: string; children?: string | null }> = ({ id, children }) => (
  <AnimatePresence initial={false}>
    {children && (
      <motion.span id={id} role="alert" className="block overflow-hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}>
        <span className="flex items-start gap-1.5 pt-1.5 text-[13px] font-bold leading-snug text-ceibo dark:text-[rgb(var(--mio-lapacho))]">
          <TriangleAlert className="mt-px h-4 w-4 shrink-0" aria-hidden /> {children}
        </span>
      </motion.span>
    )}
  </AnimatePresence>
);

/** Un campo de texto con su nombre. Con `mal` queda marcado y, si trae un motivo, se lee debajo. */
export const Campo: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { label: string; mal?: string; isDark: boolean; ancho?: string }> = ({ label, mal, isDark, ancho = '', className = '', ...input }) => {
  const id = useId();
  return (
    <div className={ancho}>
      <label htmlFor={`${id}-campo`} className="mb-1.5 block text-sm font-bold">{label}</label>
      <input id={`${id}-campo`} {...input} aria-invalid={mal != null} aria-describedby={mal ? id : undefined} className={`${field(isDark)} w-full ${className}`} />
      <Motivo id={id}>{mal}</Motivo>
    </div>
  );
};

/** Lleva el cursor al primer campo marcado de `form`. */
export const useFocoEnElMalo = (form: React.RefObject<HTMLElement>, mal: Mal) =>
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [form, mal]);
