import React from 'react';
import { tidy } from '../../../components/charts/plainText';
import dynamic from 'next/dynamic';
import { ChartSchema } from '@/types/analysis';
import ChartErrorBoundary from '@/components/ChartErrorBoundary';
import { ChartLegendExplainer } from '@/components/ChartLegendExplainer';
import { Block } from '../../../../../../src/components/dashboard/blocks';
import { HEADING } from '../../../../../../src/components/escritorio/ui';

const DynamicChartRenderer = dynamic(() => import('@/components/DynamicChartRenderer'), { ssr: false });

interface SegmentationSectionProps {
  scatterData?: ChartSchema;
  radarData?: ChartSchema;
  filename: string;
  isDark?: boolean;
}

export const SegmentationSection: React.FC<SegmentationSectionProps> = ({
  scatterData,
  radarData,
  filename,
  isDark = false,
}) => {
  if (!scatterData && !radarData) return null;

  const hasBoth = Boolean(scatterData && radarData);

  return (
    <div className="grid w-full grid-cols-1 gap-2.5 sm:gap-3 lg:grid-cols-12">
      {scatterData && (
        <Block span={hasBoth ? 6 : 12} tone="white" isDark={isDark} className="justify-between">
          <div>
            <h3 className={`mb-6 ${HEADING}`}>{tidy(scatterData.metadata?.title || 'Cuántos registros hay en cada grupo')}</h3>
            <div className="relative w-full h-[460px]">
              <ChartErrorBoundary>
                <DynamicChartRenderer
                  key={`seg-dist-${filename}`}
                  payload={scatterData}
                  height={460}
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
        <Block span={hasBoth ? 6 : 12} tone="white" isDark={isDark} className="justify-between">
          <div>
            <h3 className={`mb-6 ${HEADING}`}>{tidy(radarData.metadata?.title || 'En qué se diferencia cada grupo')}</h3>
            <div className="relative w-full h-[460px]">
              <ChartErrorBoundary>
                <DynamicChartRenderer
                  key={`seg-prof-${filename}`}
                  payload={radarData}
                  height={460}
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
    </div>
  );
};
