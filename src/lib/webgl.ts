let webgl: boolean | undefined;

/**
 * Si esta compu puede dibujar en 3D. Sin aceleración (apagada, o una placa vieja) three.js falla al arrancar y se
 * llevaba toda la página: ahí va la versión sin 3D. Se prueba una sola vez.
 */
export const hasWebGL = () => {
  if (webgl !== undefined) return webgl;
  try {
    const c = document.createElement('canvas');
    const ctx = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webgl = !!ctx;
    ctx?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
};
