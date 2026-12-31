import React from 'react';
import dynamic from 'next/dynamic';
import { ChartSchema } from '@panel/types/analysis';
import ChartErrorBoundary from '@panel/components/ChartErrorBoundary';
import { ChartLegendExplainer } from '@panel/components/ChartLegendExplainer';
import { Block } from '../../../../components/dashboard/blocks';
import { HEADING } from '../../../../components/escritorio/ui';

const DynamicChartRenderer = dynamic(() => import('@panel/components/DynamicChartRenderer'), { ssr: false });

interface FeatureImportanceSectionProps {
  chartImportance?: ChartSchema;
  chartShap?: ChartSchema;
  filename: string;
  isDark?: boolean;
  /** Para el índice: va en la primera tarjeta. */
  id?: string;
}

export const FeatureImportanceSection: React.FC<FeatureImportanceSectionProps> = ({
  chartImportance,
  chartShap,
  filename,
  isDark = false,
  id,
}) => {
  if (!chartImportance) return null;

  return (
    <>
      <Block id={id} span={7} tone="white" isDark={isDark} className="justify-between scroll-mt-36">
        <div>
          <div className="mb-6">
            <h3 className={HEADING}>Qué pesa más en el resultado</h3>
            <p className={`mt-1.5 text-sm leading-relaxed ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>Cuánto influye cada dato; la barra más larga es la que más mueve el resultado</p>
          </div>
          <div className="relative w-full" style={{ height: 'var(--mio-alto)' }}>
            <ChartErrorBoundary>
              <DynamicChartRenderer
                key={`feat-imp-${filename}`}
                payload={chartImportance}
                height="fill"
              />
            </ChartErrorBoundary>
          </div>
        </div>

        <ChartLegendExplainer
          whatItDoes="Descubre cuáles son los factores que más mueven la aguja en tu resultado final."
          whatItShows="Las barras más largas son las variables principales (lo que más influye en el resultado). Las barras cortas casi no tienen peso."
          actionHint="Enfocá tu tiempo y presupuesto en las 3 variables líderes en lugar de dispersar esfuerzos."
          collapsible={true}
          defaultOpen={false}
        />
      </Block>

      {chartShap && (
        <Block span={7} tone="white" isDark={isDark} className="justify-between scroll-mt-36">
          <div>
            <div className="mb-6">
              <h3 className={HEADING}>Hacia dónde empuja cada dato</h3>
              <p className={`mt-1.5 text-sm leading-relaxed ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>Si ayuda a subir o a bajar el resultado, y cuánto</p>
            </div>
            <div className="relative w-full" style={{ height: 'var(--mio-alto)' }}>
              <ChartErrorBoundary>
                <DynamicChartRenderer
                  key={`feat-shap-${filename}`}
                  payload={chartShap}
                  height="fill"
                />
              </ChartErrorBoundary>
            </div>
          </div>

          <ChartLegendExplainer
            whatItDoes="Mide cómo empuja cada factor: si ayuda a subir o a bajar el resultado final."
            whatItShows="Te indica en qué dirección empuja cada variable y cuánto suma o resta a tu métrica principal."
            actionHint="Usá esta información para saber exactamente qué palanca mover cuando quieras mejorar tus números."
            collapsible={true}
            defaultOpen={false}
          />
        </Block>
      )}
    </>
  );
};
