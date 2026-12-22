import React, { useEffect, useRef, useState } from 'react';
import { FOCUS } from './ui';

/**
 * El nombre de un proyecto, para escribirlo ahí mismo: Enter (o salir del campo) lo guarda, Esc lo deja
 * como estaba. Vacío vuelve a mostrarse el nombre del archivo (`placeholder`).
 */
export const Renombrar: React.FC<{
  value: string;
  /** El nombre del archivo: lo que se ve si se deja vacío. */
  placeholder: string;
  onSave: (titulo: string) => void;
  onDone: () => void;
  className?: string;
  isDark: boolean;
}> = ({ value, placeholder, onSave, onDone, className = '', isDark }) => {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    if (save && text.trim() !== value.trim()) onSave(text.trim());
    onDone();
  };
  return (
    <input
      ref={input}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(true);
        else if (e.key === 'Escape') {
          e.stopPropagation();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
      onClick={(e) => e.stopPropagation()}
      maxLength={120}
      placeholder={placeholder}
      aria-label="Nombre del proyecto"
      className={`w-full min-w-0 rounded-mio-sm px-2 ${FOCUS} ${isDark ? 'bg-white/[0.08] placeholder:text-zinc-500' : 'bg-[rgb(var(--pal-well))] placeholder:text-zinc-400'} ${className}`}
    />
  );
};
