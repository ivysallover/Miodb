import { useCallback, useEffect, useRef, useState } from 'react';
import { desktop, type PivotRequest } from './desktop';

/** Lo que se está guardando o se guardó (para mostrarlo en su carpeta), que se copió el resumen, que se cerró el diálogo del informe o lo que salió mal. */
export type Notice = { kind: 'guardando' | 'guardado'; path: string } | { kind: 'informe' } | { kind: 'copiado' } | { kind: 'error'; message: string };
/** El resumen para pegar en un mail o la planilla limpia (el PDF va por `useImpresion`). */
export type ExportFormat = 'mail' | 'xlsx' | 'csv';

const FILTERS = { xlsx: [{ name: 'Excel', extensions: ['xlsx'] }], csv: [{ name: 'CSV', extensions: ['csv'] }], png: [{ name: 'Imagen', extensions: ['png'] }] };
const message = (e: unknown) => String((e as Error)?.message || e);

/** Texto a base64 (UTF-8), de a pedazos para que un CSV grande no reviente la pila. */
function textToBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/**
 * Guardar desde la app de escritorio: exportar la planilla limpia (Excel o CSV), copiar el resumen para
 * un mail (`mailText`), y lo que guardan los gráficos (imagen y datos), que en la app no puede bajarse como en
 * el navegador. Siempre se pregunta dónde, y después se avisa con "Mostrar".
 */
export function useSaving(base: string | null, mailText: () => string | null) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  /** Pregunta dónde y guarda; avisa cómo salió. */
  const store = useCallback(async (name: string, write: (path: string) => Promise<void>, filters?: { name: string; extensions: string[] }[]) => {
    const path = await desktop.saveAs(name, filters);
    if (!path) return;
    // Solo si tarda: con una planilla chica, el aviso pasaría sin que se llegue a leer.
    const slow = window.setTimeout(() => setNotice({ kind: 'guardando', path }), 300);
    try {
      await write(path);
      setNotice({ kind: 'guardado', path });
    } catch (e) {
      setNotice({ kind: 'error', message: message(e) });
    } finally {
      window.clearTimeout(slow);
    }
  }, []);

  /** Exporta lo abierto: el resumen para un mail o la planilla limpia. */
  const exportAs = async (format: ExportFormat) => {
    if (exporting) return;
    if (format === 'mail') {
      const text = mailText();
      if (!text) return;
      return navigator.clipboard.writeText(text).then(
        () => setNotice({ kind: 'copiado' }),
        (e) => setNotice({ kind: 'error', message: `No pude copiar el resumen: ${message(e)}` }),
      );
    }
    setExporting(format);
    try {
      await store(`${base ?? 'planilla'} (limpia).${format}`, (path) => desktop.exportData(format, path), FILTERS[format]);
    } finally {
      setExporting(null);
    }
  };

  /** Guarda una tabla dinámica, preguntando dónde. */
  const exportPivot = (request: PivotRequest, format: 'xlsx' | 'csv') =>
    store(`${base ?? 'planilla'} (tabla).${format}`, (path) => desktop.exportPivot(request, format, path), FILTERS[format]);

  // Lo que guardan los gráficos (`charts/capture.ts`) pasa por acá mientras la app está abierta.
  const storeRef = useRef(store);
  storeRef.current = store;
  useEffect(() => {
    let undo: (() => void) | undefined;
    import('../../panel/components/charts/capture').then((c) => {
      c.setSaver((name, file) =>
        // Con el filtro, el diálogo deja la extensión que la app acepta escribir (`destination` en `main.rs`).
        storeRef.current(name, (path) => desktop.writeFile(path, 'dataUrl' in file ? file.dataUrl.split(',')[1] : textToBase64(file.text)), FILTERS['dataUrl' in file ? 'png' : 'csv']),
      );
      undo = () => c.setSaver(null);
    });
    return () => undo?.();
  }, []);

  // El aviso se va solo.
  useEffect(() => {
    if (!notice || notice.kind === 'guardando') return;
    const id = window.setTimeout(() => setNotice(null), 7000);
    return () => window.clearTimeout(id);
  }, [notice]);

  /** Avisa algo que salió mal al exportar por otro lado (el PDF). */
  const fail = useCallback((text: string) => setNotice({ kind: 'error', message: text }), []);

  /** El informe ya pasó por el diálogo de impresión. */
  const printed = useCallback(() => setNotice({ kind: 'informe' }), []);

  return { notice, dismiss: () => setNotice(null), fail, printed, exporting, exportAs, exportPivot };
}
