import React, { useEffect } from 'react';
import { pauseForVeil } from '@/lib/velo';

/**
 * El fondo de una ventana (filtrar, exportar, el recorrido): vidrio oscuro sobre la pantalla. Se cierra
 * tocando afuera, si hay `onClose`. Mientras está, el fondo animado y el bot del menú se quedan quietos:
 * desenfocar algo que se mueve obliga a rehacer toda la pantalla en cada cuadro.
 */
export const Velo: React.FC<{ className?: string; onClose?: () => void; children: React.ReactNode }> = ({ className = '', onClose, children }) => {
  useEffect(pauseForVeil, []);
  return (
    <div className={`mio-velo fixed inset-0 z-50 !m-0 flex justify-center ${className}`} data-no-print onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      {children}
    </div>
  );
};
