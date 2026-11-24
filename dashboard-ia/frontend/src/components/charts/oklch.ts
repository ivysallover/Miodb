/** sRGB ↔ OKLCH (Björn Ottosson): la claridad como la ve el ojo. Para armar las paletas sobrias (`src/lib/sobrias.ts`) y aclarar los colores de los gráficos en modo oscuro. */

export type Rgb = [number, number, number];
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


export const hexRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hex2 = (v: number) => v.toString(16).padStart(2, '0');
/** Un color con al menos la claridad `minL` (mismo tono y saturación): para que se lea sobre un fondo oscuro. */
export const atLeast = (hex: string, minL: number): string => {
  const [L, C, h] = oklch(hexRgb(hex));
  if (L >= minL) return hex;
  return `#${fromOklch([minL, C, h]).map(hex2).join('')}`;
};
