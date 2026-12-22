import React, { useEffect } from 'react';
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { isStill } from '@/lib/motion';

/** Las celdas de la planilla que quedan atrás y las que flotan adelante: columna y fila en una grilla de 6 × 6, y su color. */
const BACK: [number, number, string][] = [
  [0, 1, 'soft'], [1, 0, 'soft'], [2, 0, 'mute'], [4, 0, 'soft'], [5, 1, 'mute'], [0, 3, 'mute'], [5, 3, 'soft'], [0, 5, 'soft'], [2, 5, 'mute'], [3, 5, 'soft'], [5, 5, 'soft'],
];
const FRONT: [number, number, string][] = [[0, 0, 'violet'], [5, 2, 'lime'], [0, 4, 'violet'], [4, 5, 'violet']];
const TONE: Record<string, [string, string]> = {
  soft: ['bg-pal-soft-2', 'bg-pal-night-2'],
  mute: ['bg-pal-mute', 'bg-white/[0.05]'],
  violet: ['bg-pal-violet', 'bg-pal-violet'],
  lime: ['bg-pal-lime', 'bg-pal-lime'],
};

/** Cuánto se corre cada plano, en píxeles, con el mouse en el borde de la ventana: lo de atrás, poco y al revés. */
const SHIFT = { back: -8, pet: 9, front: 22 };
const SPRING = { stiffness: 90, damping: 20, mass: 0.6 };

const Plano: React.FC<{ x: MotionValue<number>; y: MotionValue<number>; by: number; className?: string; children: React.ReactNode }> = ({ x, y, by, className = '', children }) => {
  const dx = useTransform(x, (v) => v * by);
  const dy = useTransform(y, (v) => v * by);
  return <motion.div style={{ x: dx, y: dy }} className={className}>{children}</motion.div>;
};

const Celdas: React.FC<{ cells: typeof BACK; isDark: boolean }> = ({ cells, isDark }) => (
  <div className="grid h-full w-full grid-cols-6 grid-rows-6 gap-2">
    {cells.map(([c, r, tone]) => (
      <span key={`${c}-${r}`} className={`rounded-mio-sm ${TONE[tone][isDark ? 1 : 0]}`} style={{ gridColumn: c + 1, gridRow: r + 1 }} />
    ))}
  </div>
);

/**
 * La profundidad de la espera: el MIO bot entre dos planos de celdas de una planilla, que se corren apenas
 * con el mouse, cada uno a su distancia. Se mueve solo si se mueve el mouse (sin mouse no gasta nada) y
 * queda quieto con movimiento reducido. El bot no se toca: es el de siempre (`children`).
 */
export const Profundidad: React.FC<{ isDark: boolean; children: React.ReactNode }> = ({ isDark, children }) => {
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const x = useSpring(px, SPRING);
  const y = useSpring(py, SPRING);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const still = isStill();
      px.set(still ? 0 : (e.clientX / window.innerWidth) * 2 - 1);
      py.set(still ? 0 : (e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [px, py]);
  return (
    <div className="relative isolate mx-auto flex h-[200px] w-[280px] items-center justify-center lg:h-[320px] lg:w-[320px]">
      <Plano x={x} y={y} by={SHIFT.back} className="absolute inset-0 -z-10"><Celdas cells={BACK} isDark={isDark} /></Plano>
      <Plano x={x} y={y} by={SHIFT.pet}>{children}</Plano>
      <Plano x={x} y={y} by={SHIFT.front} className="pointer-events-none absolute inset-0"><Celdas cells={FRONT} isDark={isDark} /></Plano>
    </div>
  );
};
