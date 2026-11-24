import { SOBRIAS, type Sobria } from '../../dashboard-ia/frontend/src/components/charts/palettes';

/**
 * De una paleta sobria (`SOBRIAS`, compartidas con los gráficos), los colores de toda la app: las variables
 * `--pal-*` de `globals.css` (los de MIO son los de `:root`) y los tonos del fondo animado.
 *
 * Dos clases de color:
 * - **Acentos** (botones, la chispa, los lilas de texto): el color de la paleta llevado hacia blanco o negro.
 * - **Superficies** (los bloques claros y oscuros, los controles hundidos): en OKLCH, que mide la claridad como
 *   la ve el ojo. Cada una tiene la **misma claridad que en la paleta de MIO** (la escalera de planos no cambia
 *   de una paleta a otra: página, bloque, bloque suave, control) y el **tono de uno de los colores de la
 *   paleta**, con poca saturación. Así una paleta sobria es sobria pero no gris: los bloques de un papel tienen
 *   el tono del acento y los de otro el del segundo color, como en MIO el violeta y el lila.
 */

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
/** `c` llevado hacia `to` (`t` = cuánto). */
const toward = (c: Rgb, to: number, t: number): Rgb => c.map((v) => Math.round(v + (to - v) * t)) as Rgb;
const css = (c: Rgb) => c.join(' ');

// sRGB ↔ OKLCH (Björn Ottosson).
const toLin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLin = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
type Lch = [number, number, number];
export const oklch = ([r8, g8, b8]: Rgb): Lch => {
  const [r, g, b] = [toLin(r8), toLin(g8), toLin(b8)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
};
const linFromLch = ([L, C, h]: Lch): [number, number, number] => {
  const A = C * Math.cos(h), B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
/** Un color OKLCH en sRGB; si se sale de lo que la pantalla muestra, se le baja la saturación hasta que entre. */
export const fromOklch = ([L, C, h]: Lch): Rgb => {
  let c = C;
  for (let i = 0; i < 24; i++) {
    const lin = linFromLch([L, c, h]);
    if (lin.every((v) => v >= -1e-4 && v <= 1 + 1e-4)) return lin.map((v) => Math.round(Math.min(255, Math.max(0, fromLin(v))))) as Rgb;
    c *= 0.85;
  }
  return linFromLch([L, 0, h]).map((v) => Math.round(Math.min(255, Math.max(0, fromLin(v))))) as Rgb;
};

/** Acentos: de qué color sale (0 = el acento, 1 a 3 = los que le siguen en `series`) y cuánto va hacia blanco (t > 0) o negro (t < 0). */
const ACCENTS: Record<string, [0 | 1 | 2 | 3, number]> = {
  violet: [0, 0], 'violet-strong': [0, -0.16], 'violet-text': [0, -0.24], 'violet-deep': [0, -0.42],
  lime: [1, 0.42], 'lime-hover': [1, 0.55],
  lavender: [2, 0.42], 'lavender-2': [2, 0.46], 'lavender-3': [2, 0.56],
};

/**
 * Superficies: de qué color toma el tono, su claridad (la de MIO) y su saturación máxima (nunca más que la del
 * color de origen: el Grafito sigue siendo gris). Los papeles, como en MIO:
 * - del acento (0): la tinta, el bloque oscuro y el del menú, el control hundido y el texto claro sobre oscuro;
 * - del segundo color (2): los bloques suaves (lilas en MIO) y los oscuros tintados (`night`);
 * - del tercero (3): los neutros (`mute`) y los oscuros de apoyo.
 */
const SURFACES: Record<string, [0 | 2 | 3, number, number]> = {
  soft: [2, 0.912, 0.03], 'soft-2': [2, 0.929, 0.024], 'soft-3': [2, 0.947, 0.018], 'soft-4': [2, 0.889, 0.036], 'soft-5': [2, 0.876, 0.04],
  mute: [3, 0.932, 0.014], well: [0, 0.947, 0.012],
  'on-dark': [0, 0.937, 0.022], 'on-dark-2': [0, 0.853, 0.035],
  night: [2, 0.3, 0.05], 'night-2': [2, 0.255, 0.035], 'night-6': [2, 0.3, 0.045],
  'night-3': [3, 0.207, 0.022], 'night-5': [3, 0.218, 0.026],
  'night-4': [0, 0.201, 0.024], ink: [0, 0.149, 0.014], 'surface-dark': [0, 0.185, 0.022], 'surface-dark-2': [0, 0.18, 0.02],
};

/** Las variables `--pal-*` de una paleta sobria. */
export function soberVars(id: Sobria): Record<string, string> {
  const p = SOBRIAS[id];
  const colors = [p.acento, p.series[1], p.series[2], p.series[3]].map(rgb);
  const out: Record<string, string> = {};
  for (const [name, [from, t]] of Object.entries(ACCENTS)) {
    const c = colors[from];
    out[`--pal-${name}`] = css(t >= 0 ? toward(c, 255, t) : toward(c, 0, -t));
  }
  for (const [name, [from, L, C]] of Object.entries(SURFACES)) {
    const [, c, h] = oklch(colors[from]);
    out[`--pal-${name}`] = css(fromOklch([L, Math.min(C, c), h]));
  }
  return out;
}

/** Los tonos del fondo animado (0 a 1) de una paleta sobria. */
export function soberTints(id: Sobria): { violet: number[]; lavender: number[]; lime: number[] } {
  const p = SOBRIAS[id];
  const unit = (c: Rgb) => c.map((v) => v / 255);
  return { violet: unit(rgb(p.acento)), lavender: unit(toward(rgb(p.series[2]), 255, 0.42)), lime: unit(toward(rgb(p.series[1]), 255, 0.42)) };
}

/**
 * Pone los colores en toda la página: con una paleta sobria, sus variables encima de las de MIO y
 * `paleta-sobria` en <html> (los gráficos leen `data-sobria`); con `null`, los de MIO.
 */
export function applyPalette(sobria: Sobria | null, fallback: Sobria = 'acero') {
  const root = document.documentElement;
  const id = sobria ?? fallback;
  root.dataset.sobria = id;
  for (const [name, value] of Object.entries(soberVars(id))) {
    if (sobria) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
  root.classList.toggle('paleta-sobria', !!sobria);
}

export { SOBRIAS, type Sobria };
