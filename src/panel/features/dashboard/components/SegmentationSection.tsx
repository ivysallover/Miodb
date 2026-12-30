import React from 'react';
import { tidy } from '../../../components/charts/plainText';
import dynamic from 'next/dynamic';
import { ChartSchema } from '@panel/types/analysis';
import ChartErrorBoundary from '@panel/components/ChartErrorBoundary';
import { ChartLegendExplainer } from '@panel/components/ChartLegendExplainer';
import { Block } from '../../../../components/dashboard/blocks';
import { HEADING } from '../../../../components/escritorio/ui';

const DynamicChartRenderer = dynamic(() => import('@panel/components/DynamicChartRenderer'), { ssr: false });

interface SegmentationSectionProps {
  scatterData?: ChartSchema;
  radarData?: ChartSchema;
  filename: string;
  isDark?: boolean;
  /** Para el índice: va en la primera tarjeta. */
  id?: string;
}

export const SegmentationSection: React.FC<SegmentationSectionProps> = ({
  scatterData,
  radarData,
  filename,
  isDark = false,
  id,
}) => {
  if (!scatterData && !radarData) return null;

  return (
    <>
      {scatterData && (
        <Block id={id} span={7} tone="white" isDark={isDark} className="justify-between scroll-mt-36">
          <div>
            <h3 className={`mb-6 ${HEADING}`}>{tidy(scatterData.metadata?.title || 'Cuántos registros hay en cada grupo')}</h3>
            <div className="relative w-full" style={{ height: 'var(--mio-alto)' }}>
              <ChartErrorBoundary>
                <DynamicChartRenderer
                  key={`seg-dist-${filename}`}
                  payload={scatterData}
                  height="fill"
                />
              </ChartErrorBoundary>
            </div>
          </div>

          <ChartLegendExplainer
            whatItDoes="Agrupa tus datos en perfiles similares de forma automática."
            whatItShows="Muestra el tamaño relativo de cada grupo (por ejemplo, qué porcentaje representa el grupo masivo frente a los grupos exclusivos)."
            actionHint="Priorizá recursos en el grupo mayoritario y diseñá propuestas diferenciadas para los grupos de mayor valor."
            collapsible={true}
            defaultOpen={false}
          />
        </Block>
      )}

      {radarData && (
        <Block span={7} tone="white" isDark={isDark} className="justify-between scroll-mt-36">
          <div>
            <h3 className={`mb-6 ${HEADING}`}>{tidy(radarData.metadata?.title || 'En qué se diferencia cada grupo')}</h3>
            <div className="relative w-full" style={{ height: 'var(--mio-alto)' }}>
              <ChartErrorBoundary>
                <DynamicChartRenderer
                  key={`seg-prof-${filename}`}
                  payload={radarData}
                  height="fill"
                />
              </ChartErrorBoundary>
            </div>
          </div>

          <ChartLegendExplainer
            whatItDoes="Compara cómo se comporta cada grupo en base a sus características principales."
            whatItShows="Destaca en qué se diferencia cada grupo del resto (por ejemplo, quién gasta más, quién compra más seguido o quién busca precios bajos)."
            actionHint="Personalizá tus ofertas y mensajes según lo que busca cada grupo en lugar de tratar a todos por igual."
            collapsible={true}
            defaultOpen={false}
          />
        </Block>
      )}
    </>
  );
};
