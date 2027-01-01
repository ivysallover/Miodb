'use client';

import React, { useContext, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import ReactECharts from 'echarts-for-react/lib/core';
import { echarts } from '../lib/echartsCore';
import { neoBrutalistTheme } from '../lib/echartsNeoBrutalistTheme';
import { ChartSchema } from '@panel/types/analysis';
import { normalizeChartPayload } from './charts/normalizer';
import { prepareSafeDataset } from './charts/helpers';
import { buildChartOptions } from './charts/builders';
import { currentSobria, isSober } from './charts/palettes';
import { ChartsOnDemand } from './charts/onDemand';

echarts.registerTheme('neo-brutalist', neoBrutalistTheme);

// Re-export normalizeChartPayload for backward compatibility with lib/api.ts and hooks
export { normalizeChartPayload };

const WHEEL_EVENTS = ['wheel', 'mousewheel', 'DOMMouseScroll'] as const;

/**
 * Mientras la página se desliza con la rueda (o el trackpad), los gráficos no reciben el mouse
 * (`html[data-rodando]`, en globals.css): el que pasa por debajo no recalcula su resaltado ni su cartel
 * y el deslizamiento no se traba. Vuelven a responder un instante después de soltar. Con Ctrl/Cmd (para
 * hacer zoom) no se toca nada. Se instala una sola vez para toda la página.
 */
let wheelWatch = false;
function watchWheel() {
  if (wheelWatch || typeof window === 'undefined') return;
  wheelWatch = true;
  let timer = 0;
  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    const root = document.documentElement;
    if (!('rodando' in root.dataset)) root.dataset.rodando = '';
    window.clearTimeout(timer);
    timer = window.setTimeout(() => delete root.dataset.rodando, 160);
  }, { capture: true, passive: true });
}

/** En una hoja A4 son unos 300 puntos por pulgada. */
const PAPER_RATIO = 3;


interface DynamicChartRendererProps {
  payload: ChartSchema;
  height?: string | number;
  /** Para imprimir: sin animación (si no, puede salir a medio dibujar) y con los puntos que pide el papel. */
  forPaper?: boolean;
  onChartReady?: (instance: any, chartId: string) => void;
  /** Ya hay algo para ver: el gráfico o el aviso de que no hay datos. */
  onDrawn?: () => void;
}

export default function DynamicChartRenderer({
  payload: rawPayload,
  height = '100%',
  forPaper = false,
  onChartReady,
  onDrawn,
}: DynamicChartRendererProps) {
  const echartsRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(watchWheel, []);
  const onDemand = useContext(ChartsOnDemand) && !forPaper;
  const [seen, setSeen] = useState(!onDemand);
  useEffect(() => {
    const el = containerRef.current;
    if (seen || !el) return;
    const obs = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: '600px 0px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [seen]);
  const [isColorblind, setIsColorblind] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState(false);
  /** La paleta sobria en uso ('' = los colores de MIO): cambiarla vuelve a armar el gráfico. */
  const [soberPalette, setSoberPalette] = useState('');
  /** El ancho, de a 20 px (no se rearma por cada píxel): en celular algunos gráficos acomodan sus rótulos. */
  const [width, setWidth] = useState(0);

  // Normalize payload
  const payload = useMemo(() => normalizeChartPayload(rawPayload), [rawPayload]);

  // Sync colorblind mode state from localStorage and live custom events
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsColorblind(localStorage.getItem('mio_colorblind_mode') === 'true');

      const handleToggle = (e: any) => {
        setIsColorblind(Boolean(e.detail?.enabled));
      };

      window.addEventListener('mio:colorblind-changed', handleToggle);
      return () => {
        window.removeEventListener('mio:colorblind-changed', handleToggle);
      };
    }
  }, []);

  // El gráfico cuyo tema cambió: se repinta con los colores nuevos sin volver a animarse desde cero.
  const [repainted, setRepainted] = useState<unknown>(null);
  const payloadRef = useRef(rawPayload);
  payloadRef.current = rawPayload;

  // Detect dark mode from <html class="dark"> and watch for changes
  useEffect(() => {
    if (typeof document === 'undefined') return;

    let dark: boolean | null = null;
    let sober: string | null = null;
    const readDark = () => {
      const now = document.documentElement.classList.contains('dark');
      // Cuál paleta: prender los colores sobrios y cambiar de una sobria a otra repintan igual.
      const soberNow = isSober() ? currentSobria() : '';
      if ((dark !== null && dark !== now) || (sober !== null && sober !== soberNow)) setRepainted(payloadRef.current);
      dark = now;
      sober = soberNow;
      setIsDarkTheme(now);
      setSoberPalette(soberNow);
    };

    readDark();

    const obs = new MutationObserver(readDark);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-sobria'],
    });
    return () => obs.disconnect();
  }, []);

  // ResizeObserver: force echarts resize when container dimensions settle
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const obs = new ResizeObserver(() => {
      setWidth(Math.round(el.clientWidth / 20) * 20);
      if (echartsRef.current) {
        try {
          echartsRef.current.getEchartsInstance?.()?.resize();
        } catch {
          // safe: instance may be disposed during fast unmounts
        }
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // A plain wheel always scrolls the page: it never reaches the chart, so no chart can trap the
  // scroll (ECharts 6 swallows the wheel over a zoomable chart). Ctrl/Cmd + wheel still zooms.
  // WebKit (Safari and the desktop app) also sends the old `mousewheel`, which ECharts listens to there.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: Event) => { const w = e as WheelEvent; if (!w.ctrlKey && !w.metaKey) e.stopPropagation(); };
    for (const name of WHEEL_EVENTS) el.addEventListener(name, onWheel, { capture: true, passive: true });
    return () => { for (const name of WHEEL_EVENTS) el.removeEventListener(name, onWheel, { capture: true }); };
  }, []);

  const handleChartReady = useCallback(
    (instance: any) => {
      echartsRef.current = instance;
      onDrawn?.();
      if (onChartReady && payload?.chartId) {
        onChartReady(instance, payload.chartId);
      }
    },
    [onChartReady, payload?.chartId]
  );

  // Safe dataset conversion
  const safeDataset = useMemo(() => prepareSafeDataset(payload), [payload]);

  // Build chart configuration options — isDarkTheme drives adaptive palette
  const quiet = repainted === rawPayload;
  const options = useMemo(() => {
    const built = buildChartOptions(payload, safeDataset, isColorblind, isDarkTheme, width);
    return quiet || forPaper ? { ...built, animation: false } : built;
  }, [payload, safeDataset, isColorblind, isDarkTheme, soberPalette, quiet, forPaper, width]);

  // Force chart update when options, colorblind or dark mode changes
  useEffect(() => {
    if (echartsRef.current) {
      try {
        const instance = echartsRef.current.getEchartsInstance?.();
        if (instance) {
          instance.setOption(options, { notMerge: true });
        }
      } catch {
        // Safe catch for fast unmounts
      }
    }
  }, [options, isColorblind, isDarkTheme, soberPalette]);

  // Guard: Empty or invalid dataset
  const empty = !Array.isArray(payload?.dataset?.source) || payload.dataset.source.length === 0;
  useEffect(() => {
    if (empty) onDrawn?.();
  }, [empty]);
  if (empty) {
    return (
      <div className="flex flex-col items-center justify-center w-full h-full min-h-[300px] bg-tarjeta dark:bg-pal-surface-dark-2 border border-dashed border-black/20 dark:border-white/20 p-6 text-center">
        <p className="text-sm font-black text-zinc-800 dark:text-zinc-200 uppercase tracking-wider mb-1">
          Datos no disponibles
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
          No se detectaron registros suficientes para representar esta dimensión.
        </p>
      </div>
    );
  }

  // 'fill' takes the height of the parent (which must have one); everything else is a fixed height.
  const fill = height === 'fill';
  const h = fill
    ? '100%'
    : typeof height === 'number'
      ? `${height}px`
      : height === '100%'
      ? '420px'
      : height || '420px';
  const minH = fill ? 0 : 400;
  const chartTitle = payload.metadata?.title || 'Gráfico de datos';
  const chartType = payload.layoutDirectives?.chartType || 'análisis';

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={`Gráfico de ${chartType}: ${chartTitle}`}
      data-chart-title={chartTitle}
      style={{ width: '100%', height: h, minHeight: minH }}
      className="w-full h-full flex-1 relative"
    >
      <span className="sr-only">
        Gráfico interactivo de {chartType}: {chartTitle}.{' '}
        {payload.metadata?.insightSubtitle || ''}. Compatible con lectores de
        pantalla y modo de alto contraste.
      </span>
      {seen && <ReactECharts
        echarts={echarts}
        ref={echartsRef}
        option={options}
        notMerge={true}
        lazyUpdate={false}
        theme="neo-brutalist"
        style={{ height: '100%', minHeight: minH, width: '100%' }}
        opts={{ renderer: 'canvas', devicePixelRatio: forPaper ? PAPER_RATIO : Math.min(window.devicePixelRatio, 1.5) }}
        onChartReady={handleChartReady}
      />}
    </div>
  );
}
