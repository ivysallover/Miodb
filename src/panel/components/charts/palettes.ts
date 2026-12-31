import { PaletteTheme } from './types';

const DARK_ADAPTIVE = {
  text: '#f4f4f5',
  border: 'rgba(255,255,255,0.2)',
  splitLine: 'rgba(255,255,255,0.09)',
  tooltipBg: '#212a22',
  tooltipText: '#ffffff',
};

// Lines stay quiet so the data carries the chart; the tooltip is a solid ink block.
const LIGHT_ADAPTIVE = {
  text: '#2f342d',
  border: 'rgba(27,31,26,0.2)',
  splitLine: 'rgba(27,31,26,0.08)',
  tooltipBg: '#1b1f1a',
  tooltipText: '#ffffff',
};

// Ciudad verde. Los nombres son de la primera paleta y dicen el papel, no el tono. Las seis series se distinguen con
// daltonismo (ΔE2000 de 10 o más entre sí en las tres simulaciones) y en gris (9 puntos de luz o más).
export const DEFAULT_PALETTE: Omit<PaletteTheme, 'text' | 'border' | 'splitLine' | 'tooltipBg' | 'tooltipText'> = {
  violet: '#2e6b3a', // verde: la primera serie y el dato que importa (6,4:1 con blanco)
  lime: '#f3c13a', // sol: un solo destacado
  black: '#1b1f1a', // tinta
  red: '#c8372d', // ceibo: solo lo que está mal
  teal: '#6bc0e6', // cielo
  emerald: '#7a6fbf', // jacarandá de gráficos
  amber: '#f3d030', // sol de gráficos
  purple: '#db7192', // lapacho
  bg: '#fdf8ef',
};

/** Lo mismo sobre oscuro: los tonos profundos suben de luz para despegarse del bloque (3:1 o más). */
const DEFAULT_DARK = { ...DEFAULT_PALETTE, violet: '#4d8f5a', emerald: '#9a8fe0', red: '#e8685c' };

export const COLORBLIND_PALETTE: Omit<PaletteTheme, 'text' | 'border' | 'splitLine' | 'tooltipBg' | 'tooltipText'> = {
  violet: '#0033bb', // Pure Accessible Cobalt Blue (contrast > 7:1)
  lime: '#ffe500',   // Pure High-Luminance Accessible Yellow
  black: '#000000',
  red: '#d55e00',    // Accessible Vermillion
  teal: '#0072b2',    // Sky Blue
  emerald: '#009e73', // Bluish Green
  amber: '#e69f00',   // Orange
  purple: '#cc79a7',  // Reddish Purple
  bg: '#ffffff',
};

type Colors = Omit<PaletteTheme, 'text' | 'border' | 'splitLine' | 'tooltipBg' | 'tooltipText'>;

/**
 * Las paletas sobrias, para mostrar en una reunión (se elige una en Ajustes y el botón del resultado la
 * prende y la apaga). `acento` pinta los bloques de la app (`usePreferences` arma con él las variables
 * `--pal-*`) y la primera serie de los gráficos; `series`, las otras, en orden; `rojo`, lo que está mal.
 * Tonos apagados de igual peso, que se distinguen entre sí y no compiten con los números.
 */
export const SOBRIAS = {
  acero: { label: 'Acero', acento: '#3e5f86', series: ['#3e5f86', '#a8926a', '#6f8a7f', '#8a7f9e', '#5b7a99', '#4b535c'], rojo: '#a8574f' },
  grafito: { label: 'Grafito', acento: '#4a5059', series: ['#4a5059', '#a3907a', '#6b7d74', '#7d6f8c', '#8a99a8', '#2c3036'], rojo: '#9c5a52' },
  bosque: { label: 'Bosque', acento: '#3f6b57', series: ['#3f6b57', '#b08d57', '#5f7896', '#9a6f63', '#88a294', '#2b3a33'], rojo: '#a35a4c' },
  marino: { label: 'Marino', acento: '#26406e', series: ['#26406e', '#c19a3e', '#6c8f86', '#8a6f9c', '#6f8bb8', '#1c2638'], rojo: '#a64b4b' },
  tierra: { label: 'Tierra', acento: '#8a5a44', series: ['#8a5a44', '#5f7a6b', '#4f6680', '#a3955f', '#b98f78', '#3a2b24'], rojo: '#9c3f3a' },
  ciruela: { label: 'Ciruela', acento: '#5e3a63', series: ['#5e3a63', '#b0905a', '#5f7d8c', '#7f8f6a', '#a07a96', '#2e2231'], rojo: '#a9533f' },
} as const;
export type Sobria = keyof typeof SOBRIAS;
export const SOBRIA_DEFAULT: Sobria = 'acero';

/** Si la pantalla está con colores sobrios (`paleta-sobria` en <html>) y cuál (`data-sobria`). */
export const isSober = () => typeof document !== 'undefined' && document.documentElement.classList.contains('paleta-sobria');
export const currentSobria = (): Sobria => {
  const id = typeof document !== 'undefined' ? document.documentElement.dataset.sobria : undefined;
  return id && id in SOBRIAS ? (id as Sobria) : SOBRIA_DEFAULT;
};

/** La paleta sobria elegida, con los nombres de color que usan los gráficos. */
const soberColors = (): Colors => {
  const p = SOBRIAS[currentSobria()];
  const [violet, amber, emerald, purple, teal, black] = p.series;
  return { violet, lime: teal, black, red: p.rojo, teal, emerald, amber, purple, bg: '#fafafb' };
};

/**
 * El fondo del cartel que aparece al pasar el mouse, de la paleta elegida (`--pal-night-2` en oscuro, `--pal-ink`
 * en claro): con un color fijo, en una paleta sobria quedaba violeta sobre un gráfico verde o azul.
 */
const palVar = (name: string, fallback: string) => {
  if (typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(`--pal-${name}`).trim();
  return v ? `rgb(${v.split(/\s+/).join(',')})` : fallback;
};

export function getPalette(isColorblind: boolean, isDark = false): PaletteTheme {
  const base = isDark ? DARK_ADAPTIVE : LIGHT_ADAPTIVE;
  const adaptive = { ...base, tooltipBg: isDark ? palVar('night-2', base.tooltipBg) : palVar('ink', base.tooltipBg) };
  if (isColorblind) return { ...COLORBLIND_PALETTE, ...adaptive };
  return { ...(isSober() ? soberColors() : isDark ? DEFAULT_DARK : DEFAULT_PALETTE), ...adaptive };
}

export function getSeriesColors(isColorblind: boolean, isDark = false): string[] {
  return isColorblind
    ? [
        COLORBLIND_PALETTE.violet,
        COLORBLIND_PALETTE.lime,
        COLORBLIND_PALETTE.teal,
        COLORBLIND_PALETTE.amber,
        COLORBLIND_PALETTE.emerald,
        COLORBLIND_PALETTE.purple,
        COLORBLIND_PALETTE.black,
      ]
    : (() => {
        if (isSober()) return [...SOBRIAS[currentSobria()].series];
        const p = isDark ? DEFAULT_DARK : DEFAULT_PALETTE;
        return [p.violet, p.emerald, p.purple, p.teal, p.amber, isDark ? '#d6cfbf' : p.black];
      })();
}

