import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { keepPref, readPref } from '@/utils/prefs';
import { Block, ChartBlock, H2, NoteBody, type Tone } from './blocks';
import { Lado } from '@/components/escritorio/Lado';
import { glass } from '@/components/escritorio/ui';
import { PorQue } from './PorQue';
import { anomalyInsight, buildModel, chartEntries, forecastInsight, kindOf, pct, pickFeatured, tidy, type Competition, type Insight } from './insights';

/**
 * "Presentar": the analysis one idea per screen, for a meeting or a call. Same model and same
 * charts as the dashboard; arrows, space or the buttons move through it, Esc leaves.
 */

interface Props { result: any; isDark: boolean; onClose: () => void }

/**
 * Cuánto dura: corta (lo principal y qué hacer, para cinco minutos), normal (los gráficos que más dicen)
 * o completa (todos los gráficos, cómo se eligió la estimación y lo que hay para revisar). Se recuerda.
 */
type Length = 'corta' | 'normal' | 'completa';
const LENGTHS: { id: Length; label: string }[] = [{ id: 'corta', label: 'Corta' }, { id: 'normal', label: 'Normal' }, { id: 'completa', label: 'Completa' }];
const LENGTH_KEY = 'mio_presentar_largo';
const savedLength = (): Length => {
  const v = readPref(LENGTH_KEY);
  return v === 'corta' || v === 'completa' ? v : 'normal';
};

const NOTE_TONES: Tone[] = ['lav', 'ink', 'violet', 'mute'];

/**
 * Cómo se eligió la estimación, para una pantalla grande: a la izquierda el veredicto y el error del
 * ganador bien grande; a la derecha la carrera, una barra gruesa por modelo que crece una detrás de otra
 * (más corta es mejor), con la regla a superar marcada en cada una.
 */
const PredictSlide: React.FC<{ c: Competition; isDark: boolean }> = ({ c, isDark }) => {
  const max = Math.max(...c.entries.map((e) => e.error), c.simple ?? 0) || 1;
  const names = c.ganador.split(' + ');
  const winners = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : c.ganador;
  const best = Math.min(...c.entries.filter((e) => e.winner).map((e) => e.error));
  const stretch = c.puntos ? `${c.tramos} tramos de ${c.puntos} ${c.unidad}` : `${c.tramos} tramos`;
  const rule = c.simple != null ? (c.simple / max) * 100 : null;
  return (
    <>
      <Block span={5} tone="violet" kicker="MIO Predict" isDark={isDark} sheet className="lg:h-full">
        <h2 className="text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] xl:text-6xl">Compitieron {c.entries.length} modelos.</h2>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-white/85 xl:text-xl">
          Escondimos {stretch} de tu planilla y cada uno intentó adivinarlos. {c.shown ? `Ganó ${names.length > 1 ? 'el promedio de ' : ''}${winners}.` : 'Ninguno le ganó a repetir lo de antes.'}
        </p>
        {c.shown && Number.isFinite(best) && (
          <div className="mt-auto pt-8">
            <p className="text-7xl font-extrabold leading-none tracking-[-0.05em] text-pal-lime xl:text-8xl">{pct(best)} %</p>
            <p className="mt-3 text-base font-bold text-white/75">de error promedio sobre lo escondido</p>
          </div>
        )}
      </Block>
      <Block span={7} tone="white" kicker="Cuánto se equivocó cada uno (más corta, mejor)" isDark={isDark} className="lg:h-full">
        {/* El número va en su columna; el más largo ocupa el 85 % del riel, así la raya de la regla nunca queda en el borde. */}
        <ul className="flex flex-1 flex-col justify-center gap-5 xl:gap-7">
          {c.entries.map((e, i) => {
            const win = e.winner && c.shown;
            const w = Math.max(3, (e.error / max) * 85);
            return (
              <li key={e.nombre}>
                <p className="flex items-center gap-2 text-base font-bold xl:text-lg">
                  {e.nombre}
                  {win && <span className="rounded-mio-sm bg-pal-lime px-2 py-0.5 text-xs font-extrabold text-zinc-950">ganó</span>}
                </p>
                <div className="mt-2 flex items-center gap-4">
                  <div className="relative h-10 flex-1 xl:h-12">
                    <div
                      className={`mio-grow h-full rounded-mio-sm ${win ? 'bg-pal-violet' : isDark ? 'bg-white/25' : 'bg-zinc-300'}`}
                      style={{ width: `${w}%`, ['--d' as string]: `${200 + i * 140}ms` }}
                    />
                    {rule != null && <span aria-hidden className={`absolute -inset-y-1 w-0.5 ${isDark ? 'bg-pal-lime' : 'bg-pal-ink'}`} style={{ left: `${rule * 0.85}%` }} />}
                  </div>
                  <span className="w-20 shrink-0 text-right text-xl font-extrabold tabular-nums tracking-[-0.02em] xl:text-2xl">{pct(e.error)} %</span>
                </div>
              </li>
            );
          })}
        </ul>
        {c.simple != null && (
          <p className={`mt-5 flex items-center gap-2.5 text-sm ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
            <span aria-hidden className={`h-4 w-0.5 ${isDark ? 'bg-pal-lime' : 'bg-pal-ink'}`} />
            Repetir lo de antes: {pct(c.simple)} %. Es la vara: un modelo sirve si queda antes de la raya.
          </p>
        )}
      </Block>
    </>
  );
};

export const Presentar: React.FC<Props> = ({ result, isDark, onClose }) => {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [full, setFull] = useState(false);
  const [length, setLength] = useState<Length>(savedLength);
  const [listing, setListing] = useState(false);
  const filename = String(result?.filename || 'Tu planilla');

  const slides = useMemo(() => {
    const m = buildModel(result);
    const out: { key: string; label: string; node: React.ReactNode }[] = [];
    const meta = [m.nRows != null && `${m.nRows.toLocaleString('es-AR')} filas`, m.nCols != null && `${m.nCols} columnas`].filter(Boolean).join(' · ');

    const chartSlide = (key: string, chart: any, kicker: string, title: string, insight: Insight, noteKicker: string, tone: Tone) => (
      <>
        <ChartBlock span={8} chart={chart} id={`slide-${key}`} kicker={kicker} title={title} isDark={isDark} minH={300} className="lg:h-full" />
        <Block span={4} tone={tone} kicker={noteKicker} isDark={isDark} className="lg:h-full lg:overflow-y-auto">
          <NoteBody insight={insight} tone={tone} isDark={isDark} size={insight.rank.length ? 'md' : 'lg'} hint={kindOf(chart).hint} fit />
        </Block>
      </>
    );

    // Cover: what MIO found
    const tones: Tone[] = ['lav', 'ink', 'mute'];
    out.push({
      key: 'cover',
      label: 'Resumen',
      node: (
        <>
          <Block span={5} tone="violet" kicker="Análisis de tu planilla" isDark={isDark} className="lg:h-full">
            <h1 className="text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] [overflow-wrap:anywhere] sm:text-5xl xl:text-6xl">{filename}</h1>
            {meta && <p className="mt-4 text-sm font-bold text-white/70">{meta}</p>}
            <div className="mt-auto flex items-end justify-between gap-4 pt-8">
              <p className="max-w-[16rem] text-sm leading-relaxed text-white/80">Lo que sigue sale de tus datos. Pasá con las flechas del teclado o los botones de arriba.</p>
              <MioPet2D mood="celebrando" size={132} showShadow={false} animated={true} />
            </div>
          </Block>
          <div className="mio-seq flex min-h-0 flex-col gap-2.5 sm:gap-3 lg:col-span-7 lg:h-full">
            {m.findings.length > 0
              ? m.findings.map((f, i) => {
                  const strong = tones[i] === 'ink' || isDark;
                  return (
                    <Block key={i} span={12} tone={tones[i]} kicker={f.tag} isDark={isDark} className="flex-1 justify-center" sheet={strong}>
                      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                        {f.big && <p className={`font-extrabold leading-none tracking-[-0.045em] text-5xl xl:text-6xl ${strong ? (tones[i] === 'mute' ? 'text-pal-lavender' : 'text-pal-lime') : 'text-pal-violet'}`}>{f.big}</p>}
                        <p className="min-w-[14rem] flex-1 text-xl font-bold leading-[1.18] tracking-[-0.02em] xl:text-2xl">{f.text}</p>
                      </div>
                    </Block>
                  );
                })
              : (
                <Block span={12} tone="mute" kicker="Resumen" isDark={isDark} className="flex-1 justify-center">
                  <p className="text-2xl font-bold">MIO procesó la planilla, pero no encontró nada para destacar con estos datos.</p>
                </Block>
              )}
          </div>
        </>
      ),
    });

    if (result?.variation) out.push({ key: 'why', label: 'Por qué cambió', node: <PorQue v={result.variation} isDark={isDark} slide /> });

    const fIns = forecastInsight(m);
    if (m.fChart && fIns) out.push({ key: 'forecast', label: 'Qué viene', node: chartSlide('forecast', m.fChart, 'Qué viene', tidy(m.fChart.metadata?.title || 'Predicción'), fIns, m.fLocal ? 'Proyección simple' : 'La estimación', 'violet') });

    // One screen per idea: the short talk keeps the two charts with the most to tell, the normal one
    // up to six, the full one every chart.
    const entries = chartEntries(m);
    const charts = length === 'completa' ? entries : pickFeatured(entries, length === 'corta' ? 2 : 6).featured;
    charts.forEach((e, i) => {
      // En el índice y arriba, el título del gráfico: varios comparten tipo ("Comparación") y no se distinguirían.
      out.push({ key: e.key, label: e.title || e.kicker, node: chartSlide(e.key, e.chart, e.kicker, e.title, e.insight, 'En una frase', NOTE_TONES[i % NOTE_TONES.length]) });
    });

    // The full talk also shows how the estimate was chosen (MIO Predict).
    if (length === 'completa' && m.competition && (m.fChart || m.hasSeries)) {
      out.push({ key: 'predict', label: 'Cómo se eligió la estimación', node: <PredictSlide c={m.competition} isDark={isDark} /> });
    }

    const aIns = anomalyInsight(m);
    if (length !== 'corta' && m.aChart && aIns && m.oddCount > 0) {
      out.push({
        key: 'anomalies',
        label: 'Para revisar',
        node: m.aPlottable
          ? chartSlide('anomalies', m.aChart, 'Para revisar', tidy(m.aChart.metadata?.title || 'Registros fuera de lo normal'), aIns, 'Fuera de lo normal', 'ink')
          : (
            <Block span={12} tone="ink" kicker="Para revisar" isDark={isDark} className="lg:h-full">
              <div className="flex max-w-4xl flex-1 flex-col justify-center">
                <NoteBody insight={aIns} tone="ink" isDark={isDark} size="lg" />
              </div>
            </Block>
          ),
      });
    }

    if (m.steps.length) {
      out.push({
        key: 'steps',
        label: 'Qué hacer ahora',
        node: (
          <Block span={12} tone="violet" kicker="Qué hacer ahora" isDark={isDark} className="lg:h-full">
            <h2 className="text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-5xl xl:text-6xl">{['Una cosa', 'Dos cosas', 'Tres cosas'][m.steps.length - 1]} para hacer con esto.</h2>
            <ol className={`mio-seq mt-8 grid flex-1 gap-2.5 sm:gap-3 ${m.steps.length === 3 ? 'lg:grid-cols-3' : m.steps.length === 2 ? 'lg:grid-cols-2' : ''}`}>
              {m.steps.map((s, i) => {
                const few = m.steps.length < 3;
                return (
                  <li key={i} className={`flex rounded-mio-sm bg-white/[0.1] p-6 xl:p-8 ${few ? 'flex-col justify-center gap-5 lg:flex-row lg:items-center lg:justify-start lg:gap-10' : 'flex-col'}`}>
                    <span aria-hidden className={`font-extrabold leading-none tracking-[-0.05em] text-pal-lime ${few ? 'text-8xl xl:text-9xl' : 'text-7xl xl:text-8xl'}`}>{i + 1}</span>
                    <div className={few ? 'max-w-3xl' : 'mt-auto pt-6'}>
                      <p className={`font-bold leading-[1.1] tracking-[-0.025em] ${few ? 'text-3xl xl:text-5xl' : 'text-2xl xl:text-3xl'}`}>{s.title}</p>
                      <p className={`mt-3 leading-relaxed text-white/80 ${few ? 'text-lg xl:text-xl' : 'text-base xl:text-lg'}`}>{s.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Block>
        ),
      });
    }
    return out;
  }, [result, isDark, filename, length]);

  const last = slides.length - 1;
  // Al cambiar el largo, se sigue en la misma pantalla si quedó; si no, en la más cercana.
  const current = useRef('cover');
  const choose = (l: Length) => {
    keepPref(LENGTH_KEY, l);
    setLength(l);
  };
  useEffect(() => {
    const i = slides.findIndex((x) => x.key === current.current);
    setAt((a) => (i >= 0 ? i : Math.min(a, slides.length - 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides]);
  const go = useCallback((d: number) => setAt((i) => Math.max(0, Math.min(last, i + d))), [last]);

  const toggleFull = useCallback(() => {
    try {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else root.current?.requestFullscreen?.().catch(() => {});
    } catch { /* fullscreen is a nicety: the slides work without it */ }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1); }
      else if (e.key === 'Home') setAt(0);
      else if (e.key === 'End') setAt(last);
      else if (e.key === 'f' || e.key === 'F') toggleFull();
      else if (e.key === 'Escape' && listing) setListing(false);
      else if (e.key === 'Escape' && !document.fullscreenElement) onClose();
    };
    const onFull = () => setFull(!!document.fullscreenElement);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFull);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFull);
      document.body.style.overflow = prev;
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [go, last, onClose, toggleFull, listing]);

  // A finger swipe moves between slides, unless it starts on a chart (charts pan with the finger).
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const onChart = (e.target as HTMLElement).closest?.('[data-chart-title]');
    touch.current = onChart ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };

  const ctl = `min-h-[40px] rounded-mio-sm px-4 text-sm font-bold transition-colors duration-200 cursor-pointer disabled:cursor-default disabled:opacity-30 ${
    isDark ? 'bg-white/[0.08] text-white hover:bg-white/[0.16]' : 'bg-white text-zinc-900 hover:bg-pal-soft'
  }`;
  const slide = slides[Math.min(at, last)];
  current.current = slide.key;

  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={`Presentación de ${filename}`}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className={`fixed inset-0 z-[80] flex flex-col ${isDark ? 'dark bg-noche text-zinc-100' : 'bg-piedra text-zinc-950'}`}
    >
      <header className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex items-baseline gap-1.5 font-mono text-sm font-bold">MIO<span className="h-1.5 w-1.5 rounded-full bg-pal-lime" /></span>
          {/* El índice: todas las pantallas, para saltar a cualquiera. */}
          <button type="button" onClick={() => setListing(!listing)} aria-expanded={listing} className={`${ctl} inline-flex min-w-0 items-center gap-1.5`}>
            <span className="truncate">{slide.label}</span>
            <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${listing ? 'rotate-180' : ''}`} aria-hidden />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div role="radiogroup" aria-label="Largo de la presentación" className={`mio-hundido mr-2 hidden gap-1 rounded-mio p-1 md:flex ${isDark ? 'bg-white/[0.06]' : 'bg-zinc-950/[0.06]'}`}>
            {LENGTHS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={length === l.id}
                onClick={() => choose(l.id)}
                className={`min-h-[32px] rounded-mio-sm px-3 text-[13px] font-bold transition-colors duration-150 cursor-pointer ${length === l.id ? 'mio-alza bg-pal-violet text-white' : isDark ? 'text-zinc-300 hover:bg-white/[0.08]' : 'text-zinc-600 hover:bg-white'}`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <span className="mr-1 font-mono text-xs font-bold tabular-nums" aria-live="polite">
            {String(Math.min(at, last) + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </span>
          <button type="button" className={ctl} onClick={() => go(-1)} disabled={at === 0} aria-label="Anterior">←</button>
          <button type="button" className={`${ctl} !bg-pal-violet !text-white hover:!bg-pal-violet-strong`} onClick={() => go(1)} disabled={at >= last} aria-label="Siguiente">→</button>
          <button type="button" className={`${ctl} hidden sm:block`} onClick={toggleFull}>{full ? 'Salir de pantalla completa' : 'Pantalla completa'}</button>
          <button type="button" className={ctl} onClick={onClose}>Cerrar</button>
        </div>
        {listing && (
          <ol className={`absolute left-4 top-full z-10 mt-1 max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-mio p-1.5 sm:left-6 ${glass(isDark)}`}>
            {slides.map((x, i) => (
              <li key={x.key}>
                <button
                  type="button"
                  onClick={() => { setAt(i); setListing(false); }}
                  aria-current={i === at ? 'true' : undefined}
                  className={`flex min-h-[40px] w-full items-center gap-3 rounded-mio-sm px-3 text-left text-sm font-bold transition-colors duration-150 cursor-pointer ${i === at ? 'bg-pal-violet text-white' : isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-[rgb(var(--pal-well))]'}`}
                >
                  <span className="w-5 shrink-0 font-mono text-xs tabular-nums opacity-70">{i + 1}</span>
                  <span className="truncate">{x.label}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </header>

      <Lado id={slide.key} at={at} className="mio-slide grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto px-4 pb-4 sm:gap-3 sm:px-6 lg:grid-cols-12 lg:grid-rows-1 lg:overflow-hidden">
        {slide.node}
      </Lado>

      <div className={`h-1 shrink-0 ${isDark ? 'bg-white/10' : 'bg-zinc-950/10'}`} aria-hidden>
        <div className="h-full bg-pal-violet transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]" style={{ width: `${((at + 1) / slides.length) * 100}%` }} />
      </div>
    </div>,
    document.body,
  );
};

export default Presentar;
