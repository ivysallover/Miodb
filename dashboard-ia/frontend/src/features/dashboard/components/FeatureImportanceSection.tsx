import React from 'react';
import dynamic from 'next/dynamic';
import { ChartSchema } from '@/types/analysis';
import ChartErrorBoundary from '@/components/ChartErrorBoundary';
import { ChartLegendExplainer } from '@/components/ChartLegendExplainer';
import { Block } from '../../../../../../src/components/dashboard/blocks';
import { HEADING } from '../../../../../../src/components/escritorio/ui';

const DynamicChartRenderer = dynamic(() => import('@/components/DynamicChartRenderer'), { ssr: false });

interface FeatureImportanceSectionProps {
  chartImportance?: ChartSchema;
  chartShap?: ChartSchema;
  filename: string;
  isDark?: boolean;
}

export const FeatureImportanceSection: React.FC<FeatureImportanceSectionProps> = ({
  chartImportance,
  chartShap,
  filename,
  isDark = false,
}) => {
  if (!chartImportance) return null;

  const hasBoth = Boolean(chartImportance && chartShap);

  return (
    <div className="grid w-full grid-cols-1 gap-2.5 sm:gap-3 lg:grid-cols-12">
      <Block span={hasBoth ? 6 : 12} tone="white" isDark={isDark} className="justify-between">
        <div>
          <div className="mb-6">
            <h3 className={HEADING}>Qué pesa más en el resultado</h3>
            <p className={`mt-1.5 text-sm leading-relaxed ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>Cuánto influye cada dato; la barra más larga es la que más mueve el resultado</p>
          </div>
          <div className="relative w-full h-[420px]">
            <ChartErrorBoundary>
              <DynamicChartRenderer
                key={`feat-imp-${filename}`}
                payload={chartImportance}
                height={420}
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
        <Block span={hasBoth ? 6 : 12} tone="white" isDark={isDark} className="justify-between">
          <div>
            <div className="mb-6">
              <h3 className={HEADING}>Hacia dónde empuja cada dato</h3>
              <p className={`mt-1.5 text-sm leading-relaxed ${isDark ? 'text-pal-on-dark-2' : 'text-zinc-600'}`}>Si ayuda a subir o a bajar el resultado, y cuánto</p>
            </div>
            <div className="relative w-full h-[420px]">
              <ChartErrorBoundary>
                <DynamicChartRenderer
                  key={`feat-shap-${filename}`}
                  payload={chartShap}
                  height={420}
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
    </div>
  );
};
