import React, { Component, Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { hasWebGL, turnOff3D, watch3D } from '@/lib/webgl';

/** Una escena que falla se queda en su lugar: el error no sube a la página. */
class Contenida extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.warn('[MIO] sin 3D:', error.message);
    turnOff3D();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Toda escena de WebGL va acá adentro: si no se puede dibujar, o la placa la corta, queda `quieta` en su lugar. */
export const Escena3D: React.FC<{ quieta?: ReactNode; children: ReactNode }> = ({ quieta = null, children }) => {
  const on = useSyncExternalStore(watch3D, hasWebGL);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // El aviso de que se perdió la placa no sube por la página: se escucha de ida (captura).
    const el = box.current;
    el?.addEventListener('webglcontextlost', turnOff3D, true);
    return () => el?.removeEventListener('webglcontextlost', turnOff3D, true);
  }, [on]);

  if (!on) return <>{quieta}</>;
  return (
    <div ref={box} className="contents">
      <Contenida>
        <Suspense fallback={null}>{children}</Suspense>
      </Contenida>
    </div>
  );
};
