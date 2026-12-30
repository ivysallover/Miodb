/** Cuánto se puede achicar una tarjeta de su ancho cómodo para que entre otra. */
export const APRETAR = 0.78;

/**
 * Reparte tarjetas en filas sin cambiarles el orden ni dejar huecos. `comodos` es el ancho cómodo de cada una
 * (`Infinity`: va sola, de lado a lado) y `minimos`, si está, lo más angosta que puede quedar. De todas las formas de cortar las filas elige la que menos las estira
 * o las aprieta, así no queda una sola al final ocupando todo el ancho. Devuelve el ancho de cada una.
 */
export const acomodar = (comodos: number[], total: number, espacio: number, minimos: number[] = []): number[] => {
  /** Cuánto se agrandan (más de 1) o achican las de una fila para llenarla. */
  const escala = (fila: number[]) => (total - espacio * (fila.length - 1)) / fila.reduce((a, b) => a + b, 0);
  const costo = (fila: number[], desde: number) => {
    const e = escala(fila);
    if (fila.length === 1) return e > 0 ? Math.log(e) ** 2 : 0;
    return e < APRETAR || fila.some((c, k) => c * e < (minimos[desde + k] ?? 0)) ? Infinity : Math.log(e) ** 2;
  };
  // mejor[i]: el menor costo de acomodar las primeras i, y dónde empieza su última fila.
  const mejor = [{ costo: 0, desde: 0 }];
  for (let i = 1; i <= comodos.length; i++) {
    mejor[i] = { costo: Infinity, desde: i - 1 };
    for (let j = i - 1; j >= 0; j--) {
      const c = mejor[j].costo + costo(comodos.slice(j, i), j);
      if (c < mejor[i].costo) mejor[i] = { costo: c, desde: j };
    }
  }
  const anchos: number[] = [];
  for (let i = comodos.length; i > 0; i = mejor[i].desde) {
    const fila = comodos.slice(mejor[i].desde, i);
    anchos.unshift(...(fila.length === 1 ? [total] : fila.map((c) => Math.floor(c * escala(fila)))));
  }
  return anchos;
};
