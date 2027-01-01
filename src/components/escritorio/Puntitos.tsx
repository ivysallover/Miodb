import React, { useEffect, useRef } from 'react';
import { isStill } from '@/lib/motion';

const CELL = 4;
const DOTS = 32;
const LIFE_MS = 1000;
/** La trama Bayer de 4 × 4: en qué orden se apagan los puntitos, como el bot de la portada. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const COLORS = ['--mio-jacaranda', '--mio-jacaranda', '--mio-jacaranda-claro'];

/** Los puntitos del bot, una sola vez: salen de abajo al medio, se abren y se apagan en trama. Sin movimiento, nada. */
export const Puntitos: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext('2d');
    if (!g || isStill()) return;
    const ratio = window.devicePixelRatio;
    const w = el.clientWidth, h = el.clientHeight;
    el.width = w * ratio;
    el.height = h * ratio;
    g.scale(ratio, ratio);
    const css = getComputedStyle(el);
    const colors = COLORS.map((c) => `rgb(${css.getPropertyValue(c)})`);
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const t = (now - start) / LIFE_MS;
      const open = 1 - (1 - Math.min(1, t)) ** 3;
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < DOTS; i++) {
        // En abanico y parejos con la razón áurea, sin sortear nada.
        const angle = Math.PI * (0.14 + (0.72 * i) / DOTS);
        const reach = Math.sqrt(0.08 + 0.92 * ((i * 0.618) % 1)) * open;
        const x = Math.round((w / 2 + Math.cos(angle) * reach * w * 0.48) / CELL);
        const y = Math.round((h - Math.sin(angle) * reach * h * 0.95) / CELL);
        if (BAYER[(x & 3) + (y & 3) * 4] / 16 < 2 * t - 1) continue;
        g.fillStyle = colors[i % colors.length];
        g.fillRect(x * CELL, y * CELL, CELL - 1, CELL - 1);
      }
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={canvas} aria-hidden className={`pointer-events-none ${className}`} />;
};
