import { useLayoutEffect, useRef } from 'react';
import { isStill } from '@/lib/motion';

/**
 * Al ordenar, quitar o buscar, cada fila (`tr[data-id]`) va de donde se la ve a su lugar nuevo en vez de saltar.
 * Si cambia de nuevo a mitad de camino, sigue desde ahí: nunca hay que esperar a que termine.
 */
export const useDeslizar = (order: unknown) => {
  const body = useRef<HTMLTableSectionElement>(null);
  const tops = useRef(new Map<string, number>());
  const moving = useRef(new Map<string, Animation>());
  const scrollers = () => [document.scrollingElement!, body.current?.closest('table')?.parentElement].filter((e): e is HTMLElement => !!e);
  const at = scrollers().map((e) => e.scrollTop);
  useLayoutEffect(() => {
    const before = tops.current;
    // Safari corre la página y la tabla para seguir a la fila que se movió: se quedan donde estaban.
    if (before.size) scrollers().forEach((e, i) => e.scrollTo({ top: at[i], behavior: 'instant' }));
    const rows = Array.from(body.current?.querySelectorAll<HTMLTableRowElement>('tr[data-id]') ?? []);
    tops.current = new Map(rows.map((r) => [r.dataset.id!, r.offsetTop]));
    if (isStill()) return;
    for (const r of rows) {
      const id = r.dataset.id!;
      const was = before.get(id);
      if (was == null) continue;
      const going = moving.current.get(id);
      const ahead = going?.playState === 'running' ? new DOMMatrix(getComputedStyle(r).transform).m42 : 0;
      const dy = was + ahead - r.offsetTop;
      if (!dy) continue;
      going?.cancel();
      moving.current.set(id, r.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.45, 0, 0.15, 1)' }));
    }
  }, [order]);
  return body;
};
