import { SOBRIAS, type Sobria } from '../../dashboard-ia/frontend/src/components/charts/palettes';
import { fromOklch, oklch, type Rgb } from '../../dashboard-ia/frontend/src/components/charts/oklch';

/**
 * De una paleta sobria (`SOBRIAS`, compartidas con los gráficos), los colores de toda la app: las variables
 * `--pal-*` de `globals.css` (los de MIO son los de `:root`) y los tonos del fondo animado.
 *
 * Regla 60-30-10: una **base neutra** (página, menú, el bloque blanco u obsidiana), apenas teñida del acento,
 * sobre la que se apoyan **bloques de color, uno por papel y cada uno de un color distinto de la paleta**
 * (acento, segundo, tercero, cuarto, el oscuro), en su tono natural con un subtono un poco más claro (modo
 * claro, texto oscuro) o un poco más oscuro (modo oscuro, texto blanco), y la **chispa** (el color 1, aclarado).
 * La claridad se mide en OKLCH (como la ve el ojo) y es la misma para cada papel en todas las paletas: los
 * bloques oscuros de color quedan en 0,40 (no 0,20: a esa oscuridad un verde, un azul y un terracota se
 * vuelven barro) y los claros en 0,86–0,94.
 */

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
/** `c` llevado hacia `to` (`t` = cuánto). */
const toward = (c: Rgb, to: number, t: number): Rgb => c.map((v) => Math.round(v + (to - v) * t)) as Rgb;
const css = (c: Rgb) => c.join(' ');

/** Acentos: el acento mismo, más oscuro para textos y botones apretados, y la chispa (el color 1, aclarado). */
const ACCENTS: Record<string, [0 | 1, number]> = {
  violet: [0, 0], 'violet-strong': [0, -0.16], 'violet-text': [0, -0.24], 'violet-deep': [0, -0.42],
  lime: [1, 0.42], 'lime-hover': [1, 0.55],
};

/**
 * Superficies: de qué color de la paleta sale (0 = acento, 2 a 5 = los que siguen en `series`; `n` = la base
 * neutra, con el tono del acento), su claridad OKLCH y su croma máximo (nunca más que el del color).
 * - Bloques de color (`Tone` de `blocks.tsx` y `lilac` de `ui.ts`): `lav` = color 2, `mute` = color 3, la ayuda
 *   = color 4, cada uno claro (`soft…`, `mute`) en modo claro y oscuro (`night…`) en modo oscuro.
 * - `ink`: el oscuro de la paleta (color 5). `lavender`: el acento aclarado, para textos de acento sobre oscuro.
 * - La base (`surface-dark`, `night-4`, `night-5`, `well`, `on-dark`): neutra, apenas teñida del acento.
 */
const SURFACES: Record<string, [0 | 2 | 3 | 4 | 5 | 'n', number, number]> = {
  // Claros, con texto oscuro: el subtono más claro de cada color.
  soft: [2, 0.88, 0.05], 'soft-4': [2, 0.85, 0.06], 'soft-5': [2, 0.82, 0.07],
  'soft-2': [4, 0.9, 0.05], 'soft-3': [4, 0.94, 0.03],
  mute: [3, 0.9, 0.04],
  // Oscuros de color, con texto blanco: el subtono más oscuro de cada color.
  night: [2, 0.4, 0.09], 'night-6': [2, 0.35, 0.08], 'night-2': [4, 0.38, 0.07], 'night-3': [3, 0.38, 0.07],
  ink: [5, 0.2, 0.03],
  // Acento aclarado: textos y detalles de acento sobre oscuro.
  lavender: [0, 0.74, 0.1], 'lavender-2': [0, 0.74, 0.1], 'lavender-3': [0, 0.8, 0.08],
  // Base neutra.
  well: ['n', 0.947, 0.012], 'on-dark': ['n', 0.937, 0.025], 'on-dark-2': ['n', 0.853, 0.04],
  'night-4': ['n', 0.2, 0.02], 'night-5': ['n', 0.24, 0.022], 'surface-dark': ['n', 0.185, 0.018], 'surface-dark-2': ['n', 0.18, 0.016],
};

/** Las variables `--pal-*` de una paleta sobria. */
export function soberVars(id: Sobria): Record<string, string> {
  const p = SOBRIAS[id];
  const colors = [p.acento, ...p.series.slice(1)].map(rgb);
  const out: Record<string, string> = {};
  for (const [name, [from, t]] of Object.entries(ACCENTS)) {
    const c = colors[from];
    out[`--pal-${name}`] = css(t >= 0 ? toward(c, 255, t) : toward(c, 0, -t));
  }
  for (const [name, [from, L, C]] of Object.entries(SURFACES)) {
    const [, chroma, hue] = oklch(colors[from === 'n' ? 0 : from]);
    out[`--pal-${name}`] = css(fromOklch([L, Math.min(C, chroma), hue]));
  }
  return out;
}

/** Los tonos del fondo animado (0 a 1) de una paleta sobria. */
export function soberTints(id: Sobria): { violet: number[]; lavender: number[]; lime: number[] } {
  const p = SOBRIAS[id];
  const unit = (c: Rgb) => c.map((v) => v / 255);
  const lavender = soberVars(id)['--pal-lavender'].split(' ').map(Number) as Rgb;
  return { violet: unit(rgb(p.acento)), lavender: unit(lavender), lime: unit(toward(rgb(p.series[1]), 255, 0.42)) };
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

export { SOBRIAS, type Sobria, oklch };
