import { useCallback, useState } from 'react';
import { useMioStore } from '@/utils/useMioStore';
import { desktop } from './desktop';

/** Qué se imprime: por ahora, el resumen de una página (`ResumenImpreso`). */
export type PrintKind = 'resumen';

/** Desde cuándo se toma el mouse como señal de que se cerró el diálogo (no todas las ventanas avisan `afterprint`). */
const DIALOG_MS = 1500;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Imprimir lo que se eligió: se pasa a claro (el papel es blanco, sea cual sea el tema), se dibuja lo que va
 * en la hoja, se abre el diálogo del sistema y al cerrarse todo vuelve como estaba. `printing` dice qué se
 * está armando, para montarlo y avisar mientras tanto.
 */
export function useImpresion(onDone: () => void, onError: (message: string) => void) {
  const [printing, setPrinting] = useState<PrintKind | null>(null);
  const setTheme = useMioStore((s) => s.setTheme);

  const print = useCallback(async (kind: PrintKind) => {
    const root = document.documentElement;
    const theme = useMioStore.getState().theme;
    const events = ['pointermove', 'pointerdown', 'keydown'];
    const closed = () => {
      restore();
      onDone();
    };
    const restore = () => {
      window.removeEventListener('afterprint', closed);
      events.forEach((e) => window.removeEventListener(e, closed));
      root.classList.remove(`print-${kind}`);
      setTheme(theme);
      setPrinting(null);
    };
    setTheme('light');
    root.classList.add(`print-${kind}`);
    setPrinting(kind);
    try {
      await wait(100);
      window.addEventListener('afterprint', closed);
      await desktop.print();
      await wait(DIALOG_MS);
      events.forEach((e) => window.addEventListener(e, closed, { once: true }));
    } catch (e) {
      onError(`No pude abrir la impresión: ${String((e as Error)?.message || e)}`);
      restore();
    }
  }, [onDone, onError, setTheme]);

  return { printing, print };
}
