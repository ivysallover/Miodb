import { KEYS } from '@/components/escritorio/usePreferences';
import { THEME_KEY } from '@/components/escritorio/useTheme';
import { GUIDE_KEY } from '@/components/escritorio/useDesktop';
import { STILL_CLASS } from '@/lib/motion';
import { applyPalette } from '@/lib/sobrias';
import { keepPref, readPref } from '@/utils/prefs';
import { useMioStore } from '@/utils/useMioStore';
import { motorGrabado, type Falta } from './grabado';

/**
 * Pone en la página lo que la app de escritorio pone en su ventana (`window.__TAURI__`), contestado por el
 * motor grabado: así `/ejemplo` usa las mismas pantallas que la app. Se saca al salir de la página.
 */

const w = () => window as any;
let mia: unknown = null;
let salida: number | undefined;

const traer = async (archivo: string) => {
  const res = await fetch(`/data/ejemplo/${archivo}`);
  if (!res.ok) throw new Error('No pude traer el ejemplo. Revisá tu conexión y probá de nuevo.');
  return res.json();
};

/** Instala la ventana del ejemplo; `false` si la página ya corre adentro de la app. */
export function instalar(falta: (que: Falta) => void): boolean {
  window.clearTimeout(salida);
  if (w().__TAURI__) return w().__TAURI__ === mia;

  // Arranca con el tema del sitio, en el análisis ya hecho y sin el recorrido encima; después manda quien mira.
  keepPref(THEME_KEY, useMioStore.getState().theme === 'dark' ? 'oscuro' : 'claro');
  if (readPref(KEYS.onOpen) == null) keepPref(KEYS.onOpen, 'ultimo');
  if (readPref(GUIDE_KEY) == null) keepPref(GUIDE_KEY, '1');

  const escuchas = new Map<string, Set<(e: { payload: unknown }) => void>>();
  mia = {
    core: { invoke: motorGrabado({ traer, falta, emitir: (evento, payload) => escuchas.get(evento)?.forEach((fn) => fn({ payload })) }) },
    event: {
      listen: async (evento: string, fn: (e: { payload: unknown }) => void) => {
        if (!escuchas.has(evento)) escuchas.set(evento, new Set());
        escuchas.get(evento)!.add(fn);
        return () => escuchas.get(evento)?.delete(fn);
      },
    },
    dialog: {
      open: async () => (falta('abrir'), null),
      save: async () => (falta('guardar'), null),
    },
    webview: { getCurrentWebview: () => ({ setZoom: async (z: number) => void document.documentElement.style.setProperty('zoom', z === 1 ? '' : String(z)) }) },
    opener: { revealItemInDir: async () => falta('guardar'), openUrl: async (url: string) => void window.open(url, '_blank', 'noopener') },
    app: { getVersion: async () => (await traer('base.json')).version },
  };
  w().__TAURI__ = mia;
  return true;
}

/** Saca la ventana del ejemplo y lo que sus ajustes le cambiaron a la página (en el próximo turno: React puede volver a montarla enseguida). */
export function sacar() {
  salida = window.setTimeout(() => {
    if (w().__TAURI__ !== mia) return;
    delete w().__TAURI__;
    applyPalette(null);
    document.documentElement.style.removeProperty('zoom');
    document.documentElement.classList.remove(STILL_CLASS);
  });
}
