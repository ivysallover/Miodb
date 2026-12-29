import React, { useEffect, useRef } from 'react';
import vertexSource from '@/shaders/fondo/pantalla.vert.glsl?raw';
import common from '@/shaders/fondo/comun.glsl?raw';
import planilla from '@/shaders/fondo/planilla.frag.glsl?raw';
import curvas from '@/shaders/fondo/curvas.frag.glsl?raw';
import quieto from '@/shaders/fondo/quieto.frag.glsl?raw';
import { isStill } from '@/lib/motion';
import { VEIL_ATTRIBUTE, isVeiled } from '@/lib/velo';
import { FondoDatos } from './FondoDatos';
import type { FondoDatosKind } from './fondosDatos';
import { soberTints, type Sobria } from '@/lib/sobrias';

type Propio = { label: string; source: string; sharp: boolean; moves: boolean };
type DeDatos = { label: string; datos: FondoDatosKind };

/**
 * Los fondos que se pueden elegir en Ajustes, con lo que dice la pantalla de cada uno. Los de `datos`
 * son de `FONDOS_DATOS` (con three.js). Quieto no se mueve: es el que menos gasta.
 */
export const FONDOS = {
  planilla: { label: 'Planilla viva', source: planilla, sharp: true, moves: true },
  curvas: { label: 'Curvas de nivel', source: curvas, sharp: true, moves: true },
  quieto: { label: 'Quieto', source: quieto, sharp: true, moves: false },
  senal: { label: 'Señal', datos: 'deepSignal' },
  trama: { label: 'Trama', datos: 'ditherField' },
} satisfies Record<string, Propio | DeDatos>;
export type FondoKind = keyof typeof FONDOS;
type PropioKind = { [K in FondoKind]: (typeof FONDOS)[K] extends Propio ? K : never }[FondoKind];

/** Cuadros por segundo: alcanza para un movimiento lento. */
const FPS = 30;
/** La página por tema (`--mio-piedra` y `--mio-noche` de `globals.css`): la de MIO, y la neutra de las sobrias. */
const PAGES = {
  marca: { light: [245, 237, 223].map((v) => v / 255), dark: [12, 16, 12].map((v) => v / 255) },
  sobria: { light: [243, 243, 245].map((v) => v / 255), dark: [7, 7, 10].map((v) => v / 255) },
};
const pageOf = (isDark: boolean, sober: Sobria | null) => PAGES[sober ? 'sobria' : 'marca'][isDark ? 'dark' : 'light'];

/** Los tonos de MIO, de 0 a 1: el acento (verde), el segundo (jacarandá claro) y la chispa (sol). Con colores sobrios salen de la paleta elegida (`soberTints`). */
const MARCA = { violet: [0.18, 0.42, 0.227], lavender: [0.608, 0.478, 0.847], lime: [0.953, 0.757, 0.227] };

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  // Sin shader es que se perdió la placa (por ejemplo, al despertar la compu): queda el fondo de la página.
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

/** El programa de un fondo (la parte común más la suya), o `null` si la placa no lo compila. */
function link(gl: WebGL2RenderingContext, kind: PropioKind) {
  const vs = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fs = compile(gl, gl.FRAGMENT_SHADER, `${common}\n${FONDOS[kind].source}`);
  if (!vs || !fs) return null;
  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  // Ya enlazados, los shaders sueltos no hacen falta (se liberan con el programa).
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const at = (name: string) => gl.getUniformLocation(program, name);
  return { program, res: at('uRes'), time: at('uTime'), dark: at('uDark'), page: at('uPage'), scale: at('uScale'), violet: at('VIOLET'), lavender: at('LAVENDER'), lime: at('LIME') };
}

/**
 * El fondo de la app de escritorio, detrás de todo: uno de `FONDOS` (se elige en Ajustes), en el tema
 * que esté. Pinta la página entera; los que tienen líneas finas se dibujan a la resolución de la
 * pantalla (hasta 1,5) y los difusos a la mitad, que no se nota. Se pausa con la ventana oculta y, con
 * menos movimiento, queda quieto. Sin WebGL2 queda la planilla de fondo de la página.
 */
export const Fondo: React.FC<{ kind: FondoKind; isDark: boolean; sober: Sobria | null }> = ({ kind, isDark, sober }) => {
  const fondo = FONDOS[kind];
  if ('datos' in fondo) {
    // Los de datos son transparentes: van sobre el color de la página. Los colores salen de la paleta.
    const [r, g, b] = pageOf(isDark, sober).map((v) => Math.round(v * 255));
    return (
      <div aria-hidden data-no-print className="pointer-events-none fixed inset-0 -z-10" style={{ background: `rgb(${r} ${g} ${b})` }}>
        <FondoDatos kind={fondo.datos} isDark={isDark} />
      </div>
    );
  }
  return <Propio kind={kind as PropioKind} isDark={isDark} sober={sober} />;
};

const Propio: React.FC<{ kind: PropioKind; isDark: boolean; sober: Sobria | null }> = ({ kind, isDark, sober }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dark = useRef(isDark);
  const tint = useRef(sober);
  const redraw = useRef<() => void>(() => undefined);

  useEffect(() => {
    dark.current = isDark;
    tint.current = sober;
    redraw.current();
  }, [isDark, sober]);

  useEffect(() => {
    const el = canvas.current;
    const gl = el?.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    const p = gl && link(gl, kind);
    if (!el || !gl || !p) return;
    gl.useProgram(p.program);
    const { sharp, moves } = FONDOS[kind];
    const start = performance.now();
    let frame = 0;
    let last = 0;
    let scale = 1;

    const draw = (now: number) => {
      gl.uniform2f(p.res, el.width, el.height);
      gl.uniform1f(p.time, (now - start) / 1000);
      gl.uniform1f(p.dark, dark.current ? 1 : 0);
      gl.uniform3fv(p.page, pageOf(dark.current, tint.current));
      gl.uniform1f(p.scale, scale);
      const colors = tint.current ? soberTints(tint.current) : MARCA;
      gl.uniform3fv(p.violet, colors.violet);
      gl.uniform3fv(p.lavender, colors.lavender);
      gl.uniform3fv(p.lime, colors.lime);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const resize = () => {
      scale = sharp ? Math.min(window.devicePixelRatio || 1, 1.5) : 0.5;
      el.width = Math.max(1, Math.round(window.innerWidth * scale));
      el.height = Math.max(1, Math.round(window.innerHeight * scale));
      gl.viewport(0, 0, el.width, el.height);
      draw(performance.now());
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < 1000 / FPS) return;
      last = now;
      draw(now);
    };
    /**
     * Anda si se mueve, la ventana se ve y está al frente, no hay un diálogo encima y no hay que quedarse
     * quieto; si no, queda el último cuadro (mientras usás otra app el fondo no gasta nada).
     */
    const play = () => {
      cancelAnimationFrame(frame);
      if (moves && !document.hidden && document.hasFocus() && !isVeiled() && !isStill()) frame = requestAnimationFrame(loop);
    };

    redraw.current = () => draw(performance.now());
    resize();
    play();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', play);
    window.addEventListener('focus', play);
    window.addEventListener('blur', play);
    // Se vuelve a mirar si hay que quedarse quieto cuando cambia lo que se eligió en Ajustes o se abre un diálogo.
    const watch = new MutationObserver(play);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class', VEIL_ATTRIBUTE] });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', play);
      window.removeEventListener('focus', play);
      window.removeEventListener('blur', play);
      watch.disconnect();
      redraw.current = () => undefined;
      gl.deleteProgram(p.program);
    };
  }, [kind]);

  return <canvas ref={canvas} aria-hidden data-no-print className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
};
