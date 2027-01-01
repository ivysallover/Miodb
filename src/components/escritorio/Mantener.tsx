import React, { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { DANGER, soft } from './ui';

/** Cuánto hay que apretar, y cuánto más rápido se vacía al soltar. */
const HOLD_MS = 1400;
const BACK = -4;

/**
 * Un botón para lo que no se deshace: hay que mantenerlo apretado (con el mouse, o con Enter o espacio) hasta que
 * se llena; si se suelta antes, se vacía y no pasa nada. Un lector de pantalla no puede mantener: lo toca dos veces.
 */
export const Mantener: React.FC<{ label: string; onConfirm: () => void; disabled?: boolean; isDark: boolean }> = ({ label, onConfirm, disabled, isDark }) => {
  const fill = useRef<HTMLSpanElement>(null);
  const run = useRef<Animation | null>(null);
  const [asked, setAsked] = useState(false);
  // Con la API de animaciones y no con CSS: es cuánto falta, así que se ve también con movimiento reducido.
  const press = () => {
    run.current ??= fill.current!.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: HOLD_MS, fill: 'both' });
    run.current.playbackRate = 1;
    run.current.onfinish = () => {
      run.current?.cancel();
      onConfirm();
    };
    run.current.play();
  };
  const release = () => {
    if (run.current?.playState !== 'running') return run.current?.cancel();
    run.current.onfinish = null;
    run.current.playbackRate = BACK;
  };
  const key = (act: () => void) => (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat) act();
  };
  const text = <><Trash2 className="h-4 w-4" aria-hidden /> {asked ? 'Tocá de nuevo para borrar' : label}</>;
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => e.button === 0 && press()}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onBlur={release}
      onKeyDown={key(press)}
      onKeyUp={key(release)}
      onClick={(e) => e.detail === 0 && (asked ? onConfirm() : setAsked(true))}
      className={`${soft(isDark)} relative touch-none select-none overflow-hidden`}
    >
      {text}
      <span ref={fill} aria-hidden className={`${DANGER} pointer-events-none absolute inset-0 [clip-path:inset(0_100%_0_0)]`}>{text}</span>
    </button>
  );
};
