/**
 * Mientras hay una ventana abierta con su fondo de vidrio (`Velo`), `data-velo` en <html>: lo que se mueve
 * detrás se pausa. Es un atributo y no una clase para no despertar a quienes miran las clases de <html>
 * (el tema y la paleta).
 */
export const VEIL_ATTRIBUTE = 'data-velo';
let open = 0;

/** Pone la marca; devuelve cómo sacarla (se va con la última ventana). */
export function pauseForVeil(): () => void {
  open += 1;
  document.documentElement.setAttribute(VEIL_ATTRIBUTE, '');
  let done = false;
  return () => {
    if (done) return;
    done = true;
    open -= 1;
    if (open === 0) document.documentElement.removeAttribute(VEIL_ATTRIBUTE);
  };
}

export const isVeiled = () => document.documentElement.hasAttribute(VEIL_ATTRIBUTE);
