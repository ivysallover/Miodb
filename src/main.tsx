import React, { Component, ErrorInfo, ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import './styles/globals.css';

/**
 * Si la web se publicó con la pestaña abierta, las piezas que pide ya no existen (Cloudflare devuelve la página y
 * el navegador dice «'text/html' is not a valid JavaScript MIME type»): se recarga una vez para traer la nueva.
 * La marca evita recargar en círculo si el problema es otro.
 */
window.addEventListener('vite:preloadError', (event) => {
  if (sessionStorage.getItem('mio_recargada')) return;
  sessionStorage.setItem('mio_recargada', '1');
  event.preventDefault();
  window.location.reload();
});
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('mio_recargada'), 10_000));

/** En la app de escritorio, anota el error en el registro de la compu (`tauri-plugin-log`, nivel 5 = error). */
const keepInLog = (message: string) => {
  const invoke = (window as { __TAURI__?: { core?: { invoke?: (cmd: string, args: unknown) => Promise<unknown> } } }).__TAURI__?.core?.invoke;
  invoke?.('plugin:log|log', { level: 5, message }).catch(() => undefined);
};

/** Lo último que atrapa un error: quien usa MIO ve qué hacer; el detalle va a la consola y al registro de la app. */
class RootErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const where = (errorInfo.componentStack || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8).join('\n');
    console.error('[MIO Root Error Caught]:', error, errorInfo);
    keepInLog(`pantalla: ${error.message}\n${where}\n${error.stack || ''}`);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="flex min-h-screen items-center justify-center bg-piedra p-6 text-tinta dark:bg-noche dark:text-white">
        <div className="max-w-md">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">Algo se trabó.</h1>
          <p className="mt-3 text-lg leading-relaxed">La pantalla no se pudo mostrar. Recargala y probá de nuevo: lo que tenías guardado sigue ahí.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-6 min-h-[52px] cursor-pointer rounded-mio-sm bg-verde px-7 text-base font-bold text-white">
            Recargar
          </button>
        </div>
      </main>
    );
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>
);

// Dev only: the landing is built on pinned ScrollTriggers. A hot update remounts a section without
// undoing the pin spacers GSAP already inserted, which leaves the page taller than it should be and
// the scroll animations half dead until a manual reload. A code change therefore reloads the page.
if (import.meta.hot) {
  import.meta.hot.on('vite:beforeUpdate', (payload) => {
    if (payload.updates.some((u) => /\.(tsx?|jsx?)$/.test(u.path))) window.location.reload();
  });
}
