import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { FOCUS, TITLE, slab, slabHover, slabText } from '@/components/escritorio/ui';
import { BajarMio } from './BajarMio';
import type { Falta } from './grabado';

const TEXTOS: Record<Falta, { titulo: string; texto: string }> = {
  abrir: { titulo: 'Tu planilla se abre en la app.', texto: 'Este es un ejemplo con datos de muestra. MIO se instala en tu compu y analiza ahí: tu planilla no se sube a ningún lado.' },
  guardar: { titulo: 'Los archivos los guarda la app.', texto: 'En el ejemplo podés ver el informe con «PDF». El Excel, el CSV y las imágenes se guardan desde MIO en tu compu.' },
  base: { titulo: 'A tu base se conecta la app.', texto: 'MIO se conecta desde tu compu a PostgreSQL y MySQL, solo para leer. Lo que escribiste acá no se guardó ni se envió.' },
  compartir: { titulo: 'Compartir es de la app.', texto: 'Con MIO instalado, mandás el resultado con un enlace y quien lo recibe lo abre sin cuenta. La planilla no se sube.' },
};

/** Al tocar en el ejemplo algo que solo hace la app: por qué no se puede acá y de dónde bajarla. */
export const FaltaLaApp: React.FC<{ que: Falta; isDark: boolean; onClose: () => void }> = ({ que, isDark, onClose }) => {
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    cerrar.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      antes?.focus?.();
    };
  }, [onClose]);
  const t = TEXTOS[que];
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-pal-ink/60 p-3 sm:items-center" data-no-print onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby="falta-titulo"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
        className={`w-full max-w-2xl rounded-mio p-6 sm:p-8 ${slab(isDark)}`}
      >
        <div className="flex items-start justify-between gap-4">
          <MioPet2D mood="reposo" size={84} showShadow={false} animated />
          <button ref={cerrar} type="button" onClick={onClose} aria-label="Seguir con el ejemplo" className={`flex h-11 w-11 items-center justify-center rounded-mio-sm cursor-pointer ${FOCUS} ${slabHover(isDark)}`}>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <h2 id="falta-titulo" className={`mt-4 ${TITLE}`}>{t.titulo}</h2>
        <p className={`mb-6 mt-3 max-w-xl text-base leading-relaxed ${slabText(isDark)}`}>{t.texto}</p>
        <BajarMio isDark={isDark} />
      </motion.section>
    </div>
  );
};
