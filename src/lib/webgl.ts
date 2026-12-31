/**
 * Si esta compu puede dibujar en 3D. Sin aceleración (apagada, o una placa vieja) three.js falla al arrancar y se
 * llevaba toda la página: ahí va la versión quieta. Se prueba una sola vez, y si más tarde una escena falla o la
 * placa la corta, `turnOff3D` pasa toda la web a esa versión.
 */
let webgl: boolean | undefined;
const watchers = new Set<() => void>();

const probe = () => {
  try {
    const c = document.createElement('canvas');
    const ctx = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    ctx?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!ctx;
  } catch {
    return false;
  }
};

export const hasWebGL = () => (webgl ??= probe());

export const turnOff3D = () => {
  webgl = false;
  watchers.forEach((tell) => tell());
};

/** Avisa si el 3D se apaga. Devuelve cómo dejar de escuchar. */
export const watch3D = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};
