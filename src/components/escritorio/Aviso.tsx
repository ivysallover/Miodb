import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, FolderSearch, Loader2, TriangleAlert, X } from 'lucide-react';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { Puntitos } from './Puntitos';
import { desktop, fileName } from './desktop';
import type { Notice } from './useSaving';
import { FOCUS, glass, muted, soft } from './ui';

/** El aviso de abajo: qué se está guardando o se guardó (con "Mostrar en la carpeta"), que se copió el resumen o qué salió mal. Se va solo. */
export const Aviso: React.FC<{ notice: Notice; isDark: boolean; onClose: () => void }> = ({ notice, isDark, onClose }) => {
  const saved = notice.kind === 'guardado';
  const ok = notice.kind !== 'error';
  const saving = notice.kind === 'guardando';
  const Icon = saving ? Loader2 : ok ? CheckCircle2 : TriangleAlert;
  return (
    <motion.div
      role={ok ? 'status' : 'alert'}
      data-no-print
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
      className={`fixed bottom-4 right-4 z-50 flex max-w-md items-center gap-3 rounded-mio py-3 pl-4 pr-2 ${glass(isDark)}`}
    >
      {notice.kind === 'informe' ? (
        <span className="relative -my-1 shrink-0">
          <Puntitos className="absolute bottom-1/2 left-1/2 h-20 w-32 -translate-x-1/2" />
          <span className="relative block"><MioPet2D mood="celebrando" size={44} showShadow={false} animated /></span>
        </span>
      ) : (
        <Icon className={`h-5 w-5 shrink-0 ${saving ? 'animate-spin' : ''} ${ok ? 'text-pal-violet' : 'text-ceibo'}`} aria-hidden />
      )}
      <p className="min-w-0 text-sm">
        {(saved || saving) && (
          <>
            {saved ? 'Guardado' : 'Guardando'}: <strong className="font-bold [overflow-wrap:anywhere]">{fileName(notice.path)}</strong>
          </>
        )}
        {notice.kind === 'informe' && 'Informe listo. Si lo guardaste como PDF, quedó en la carpeta que elegiste.'}
        {notice.kind === 'copiado' && 'Copié el resumen: pegalo en un mail.'}
        {notice.kind === 'error' && <span className={muted(isDark)}>{notice.message}</span>}
      </p>
      {saved && (
        <button type="button" onClick={() => desktop.reveal(notice.path)} className={`${soft(isDark)} min-h-[36px] shrink-0 px-3`}>
          <FolderSearch className="h-4 w-4" aria-hidden /> Mostrar
        </button>
      )}
      <button type="button" onClick={onClose} aria-label="Cerrar el aviso" className={`rounded-mio-sm p-2 cursor-pointer ${FOCUS} ${isDark ? 'hover:bg-white/10' : 'hover:bg-[rgb(var(--pal-well))]'}`}>
        <X className="h-4 w-4" aria-hidden />
      </button>
    </motion.div>
  );
};
