/**
 * Los estilos que comparten las pantallas de la app de escritorio, en un solo lugar: contorno de foco,
 * botones, la losa obsidiana y los colores de superficie y texto secundario según el modo.
 *
 * Formas y medidas (una sola regla para todas las pantallas):
 * - Todo lo que se toca (botón, opción, campo) tiene la esquina chica (`rounded-mio-sm`); los bloques y
 *   los rieles, la grande (`rounded-mio`). Un riel lleva `p-1.5`: su esquina es la de adentro más el margen.
 * - Tres planos: la página, el bloque (con su sombra larga y difusa, en `globals.css`) y los controles
 *   hundidos en él con su propio tono (`bg-[rgb(var(--pal-well))]`, no el gris de la página: si no, parecen un agujero).
 * - Lo elegido sube del riel (`mio-alza`); campos y rieles van hundidos (`mio-hundido`). Vidrio solo en lo que
 *   flota: menús y avisos (`glass`), el fondo de una ventana (`Velo`) y el encabezado fijo de una tabla (`mio-cabezal`).
 * - Tres alturas: 40 px dentro de un riel o una barra (`tool`, `Segmented`), 44 px un botón suelto
 *   (`soft`, `DANGER`, `field`) y 52 px el principal (`PRIMARY`, `action`): un riel mide lo mismo que él.
 * - Dos anchos: los resultados ocupan toda la ventana y suman tarjetas por fila (`Bento`); las pantallas que se
 *   leen o se completan (`LECTURA`) van centradas y no pasan de un ancho cómodo.
 * - Tres rellenos de bloque: `PAD.compact`, `PAD.normal` y `PAD.big`; dos tamaños de título: `TITLE` y `HEADING`.
 */
export const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pal-violet';

/** El botón principal (lima): la acción más importante de una pantalla. */
export const PRIMARY = `inline-flex min-h-[52px] items-center gap-2.5 rounded-mio-sm bg-pal-lime px-7 text-base font-bold text-zinc-950 transition-colors duration-200 hover:bg-pal-lime-hover active:scale-[0.97] cursor-pointer disabled:opacity-50 ${FOCUS}`;

/** Un botón grande de una fila de acciones (al lado de un riel, a su altura): violeta si es el principal. */
export const action = (isDark: boolean, on = false) =>
  `inline-flex min-h-[52px] items-center gap-2 rounded-mio-sm px-5 text-sm font-bold transition-colors duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-default ${FOCUS} ${
    on ? 'bg-pal-violet text-white hover:bg-pal-violet-strong' : isDark ? 'bg-white/[0.06] hover:bg-white/[0.12]' : 'bg-[rgb(var(--pal-well))] hover:bg-pal-soft'
  }`;

/** El fondo de un riel (un grupo de opciones o botones de 40 px): con `rounded-mio p-1.5`. */
export const rail = (isDark: boolean) => `mio-hundido rounded-mio p-1.5 ${isDark ? 'bg-white/[0.06]' : 'bg-[rgb(var(--pal-well))]'}`;

/** El ancho de las pantallas que se leen o se completan: Inicio, Guía, Ajustes, etc. */
export const LECTURA = 'mx-auto max-w-[1240px]';

/** Los rellenos de un bloque: compacto (listas, barras), normal (casi todo) y destacado (la portada de una pantalla). */
export const PAD = { compact: 'p-5 sm:p-7', normal: 'p-6 sm:p-8', big: 'p-8 sm:p-12' } as const;

/** El título de una pantalla (uno por pantalla) y el de un bloque. */
export const TITLE = 'text-3xl font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-[2.5rem]';
export const HEADING = 'text-xl font-extrabold leading-tight tracking-[-0.025em] sm:text-2xl';

/** Un botón para algo que no se deshace (borrar), en rojo oscuro. */
export const DANGER = `inline-flex min-h-[44px] items-center gap-2 rounded-mio-sm bg-ceibo-fuerte px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-ceibo-medio active:scale-[0.97] cursor-pointer disabled:opacity-50 ${FOCUS}`;

/** Un enlace de texto (ir a otra pantalla). */
export const LINK = `inline-flex min-h-[44px] items-center gap-1.5 rounded-mio-sm px-1 text-sm font-bold underline-offset-4 hover:underline cursor-pointer ${FOCUS}`;

/** Un botón secundario, sobre la superficie de la pantalla. */
export const soft = (isDark: boolean) =>
  `inline-flex min-h-[44px] items-center gap-2 rounded-mio-sm px-5 text-sm font-bold transition-colors duration-200 active:scale-[0.97] cursor-pointer disabled:opacity-50 ${FOCUS} ${isDark ? 'bg-white/[0.08] hover:bg-white/[0.16]' : 'bg-[rgb(var(--pal-well))] hover:bg-pal-soft'}`;

/** Un botón de una barra de herramientas: la misma altura que las opciones de `Segmented` (40 px), para que todo quede en línea. */
export const tool = (isDark: boolean, on = false) =>
  `inline-flex min-h-[40px] items-center gap-2 rounded-mio-sm px-4 text-sm font-bold transition-colors duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-default ${FOCUS} ${
    on ? 'mio-alza bg-pal-violet text-white hover:bg-pal-violet-strong' : isDark ? 'hover:bg-white/[0.08]' : 'hover:bg-[rgb(var(--pal-well))]'
  }`;

/** Un campo de selección o de texto; con `aria-invalid` queda marcado (`globals.css`). */
export const field = (isDark: boolean) =>
  `mio-hundido min-h-[44px] rounded-mio-sm px-3 text-base font-medium disabled:opacity-60 ${FOCUS} ${isDark ? 'bg-white/[0.08] text-white placeholder:text-zinc-500' : 'bg-[rgb(var(--pal-well))] text-zinc-950 placeholder:text-zinc-500'}`;

/**
 * El bloque principal de cada pantalla (menú, inicio, guía, análisis): en modo oscuro, obsidiana apenas
 * levantada para que no se pierda contra la página; en modo claro, blanco. Con su texto secundario,
 * el fondo al pasar por encima y el riel de una barra.
 */
export const slab = (isDark: boolean) => (isDark ? 'bg-pal-night-4 text-white' : 'bg-white text-zinc-950');
export const slabText = (isDark: boolean) => (isDark ? 'text-pal-on-dark-2' : 'text-zinc-600');
export const slabHover = (isDark: boolean) => (isDark ? 'hover:bg-white/[0.07] hover:text-white' : 'hover:bg-[rgb(var(--pal-well))] hover:text-zinc-950');
export const track = (isDark: boolean) => (isDark ? 'bg-white/10' : 'bg-zinc-950/10');

/** Lo que flota encima de la pantalla (menús, avisos): vidrio, con su sombra (`globals.css`). Nunca un bloque apoyado. */
export const glass = (isDark: boolean) => `mio-vidrio ${isDark ? 'text-white' : 'text-zinc-950'}`;

/** El bloque de superficie (blanco o casi negro) y el texto secundario sobre él. */
export const surface = (isDark: boolean) => (isDark ? 'bg-pal-surface-dark text-white' : 'bg-white text-zinc-950');
export const muted = (isDark: boolean) => (isDark ? 'text-zinc-400' : 'text-zinc-600');

/** El bloque lila (ayuda y guía), apenas violeta en los dos modos. */
export const lilac = (isDark: boolean) => (isDark ? 'bg-pal-night-2 text-white' : 'bg-pal-soft-2 text-zinc-950');
