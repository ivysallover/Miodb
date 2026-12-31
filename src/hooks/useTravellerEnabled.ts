import { useEffect, useState } from 'react';

const WIDE = '(min-width: 1024px)';
const REDUCED = '(prefers-reduced-motion: reduce)';

// Sin WebGL (aceleración apagada, placa vieja) las escenas 3D quedan vacías: esa compu recibe lo de móvil.
let webgl: boolean | undefined;
const hasWebGL = () => {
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

const read = () =>
  typeof window !== 'undefined' &&
  window.matchMedia(WIDE).matches &&
  !window.matchMedia(REDUCED).matches &&
  hasWebGL();

/**
 * Is the travelling 3D specimen on? Desktop-width screens with WebGL that did not ask for reduced motion.
 * Everyone else keeps the previous behaviour (static hero stage on wide + reduced motion, the 2D
 * companion on phones and tablets), so nothing downloads three.js that did not before.
 */
export function useTravellerEnabled(): boolean {
  const [on, setOn] = useState(read);

  useEffect(() => {
    const queries = [window.matchMedia(WIDE), window.matchMedia(REDUCED)];
    const update = () => setOn(read());
    queries.forEach((q) => q.addEventListener('change', update));
    return () => queries.forEach((q) => q.removeEventListener('change', update));
  }, []);

  return on;
}
