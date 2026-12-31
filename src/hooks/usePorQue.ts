import { useEffect, useState } from 'react';
import type { VariationSchema } from '@panel/types/analysis';

/** Por qué cambió el último mes de las ventas del ejemplo, como lo calculó el motor (`scripts/grabar_ejemplo.mjs`). */
export function usePorQue() {
  const [v, setV] = useState<VariationSchema | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch('/data/ejemplo/porque.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => vivo && setV(x), () => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  return v;
}

const plata = (n: number) => '$' + Math.round(n).toLocaleString('es-AR');
const conSigno = (n: number, texto: string) => `${n < 0 ? '−' : '+'}${texto}`;
const mes = (dia: string) => new Date(`${dia}T12:00:00`).toLocaleDateString('es-AR', { month: 'long' });

/** Lo que muestran los bloques de la portada: el mes, cuánto cambió y, por cada forma de abrirlo, lo que más pesó. */
export function resumenPorQue(v: VariationSchema, cuantos: number) {
  return {
    antes: mes(v.antes.desde),
    despues: mes(v.despues.desde),
    subio: v.diferencia >= 0,
    cambio: conSigno(v.diferencia, String(Math.round(Math.abs(v.variacion ?? 0) * 100))),
    grupos: v.categorias.slice(0, 3).map((c) => {
      const nombre = c.nombre.replace(/\s*\(.*\)$/, '');
      const mayor = Math.max(...c.valores.map((x) => Math.abs(x.diferencia)), 1e-9);
      return {
        nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1),
        filas: c.valores.slice(0, cuantos).map((x) => ({
          valor: x.valor,
          diferencia: conSigno(x.diferencia, plata(Math.abs(x.diferencia))),
          antes: plata(x.antes),
          parte: Math.abs(x.diferencia) / mayor,
        })),
      };
    }),
  };
}
