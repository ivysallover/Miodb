import React, { useRef } from 'react';

/** Lo que se reemplaza (una vista, una pantalla, un paso) entra por el lado al que se va: avanzar, desde la derecha; volver, desde la izquierda. */
export const Lado: React.FC<Omit<React.HTMLAttributes<HTMLDivElement>, 'id'> & { id: string | number; at: number }> = ({ id, at, className = 'mio-entra', children, ...rest }) => {
  const last = useRef({ id, at, side: 0 });
  if (last.current.id !== id) last.current = { id, at, side: Math.sign(at - last.current.at) };
  return <div key={id} {...rest} className={className} style={{ ['--lado' as string]: last.current.side }}>{children}</div>;
};
