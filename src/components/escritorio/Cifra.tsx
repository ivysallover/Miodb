import React, { useLayoutEffect, useRef } from 'react';
import { isStill } from '@/lib/motion';
import { num } from './desktop';

const RUN_MS = 450;

/** Un número que, al cambiar, corre del valor que se ve al nuevo. `from`: desde cuál arranca la primera vez. */
export const Cifra: React.FC<{ value: number; from?: number; decimals?: number }> = ({ value, from = value, decimals = 0 }) => {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef(from);
  useLayoutEffect(() => {
    const start = shown.current;
    shown.current = value;
    if (start === value || isStill()) return;
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const left = (1 - Math.min(1, Math.max(0, now - began) / RUN_MS)) ** 3;
      shown.current = value + (start - value) * left;
      el.current!.firstChild!.nodeValue = num(shown.current, decimals);
      if (left) frame = requestAnimationFrame(step);
    };
    step(began);
    return () => cancelAnimationFrame(frame);
  }, [value, decimals]);
  return <span ref={el} className="tabular-nums">{num(value, decimals)}</span>;
};
