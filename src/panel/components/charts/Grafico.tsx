import React, { Suspense, lazy, useState } from 'react';
import { Esqueleto } from './Esqueleto';

const DynamicChartRenderer = lazy(() => import('../DynamicChartRenderer'));

/**
 * Un gráfico con su espera: primero su forma en gris (`Esqueleto`) y, cuando está listo, uno se funde con el otro.
 * `id`: si cambia, el gráfico se arma de nuevo (con su animación), sin volver a pasar por la espera.
 */
export const Grafico: React.FC<Omit<React.ComponentProps<typeof DynamicChartRenderer>, 'onDrawn'> & { id?: string }> = ({ id, ...chart }) => {
  const [drawn, setDrawn] = useState(false);
  const [gone, setGone] = useState(false);
  const fade = 'transition-opacity duration-500 ease-out';
  return (
    <div className={`relative w-full ${chart.height === 'fill' ? 'h-full' : ''}`}>
      {!gone && (
        <div className={`absolute inset-0 ${fade} ${drawn ? 'opacity-0' : ''}`} onTransitionEnd={() => setGone(true)}>
          <Esqueleto tipo={chart.payload?.layoutDirectives?.chartType} />
        </div>
      )}
      <div className={`h-full ${fade} ${drawn ? '' : 'opacity-0'}`}>
        <Suspense fallback={null}>
          <DynamicChartRenderer key={id} {...chart} onDrawn={() => setDrawn(true)} />
        </Suspense>
      </div>
    </div>
  );
};
