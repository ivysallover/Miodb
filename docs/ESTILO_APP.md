# Estilo de la app (escritorio y resultado)

Las reglas que hay que mirar **antes de tocar una pantalla** de la app de escritorio, del resultado de un
análisis (también el de la web y el compartido) o de un gráfico. La marca en general está en `BRANDING.md`;
esto es cómo se aplica dentro de la app. Si algo de acá contradice `DESIGN.md`, manda esto (y `CLAUDE.md`).

Los valores viven en código, en un solo lugar cada uno:

| Qué | Dónde |
|---|---|
| Colores (variables `--pal-*`) | `src/styles/globals.css` (`:root`) |
| Cómo los arma una paleta sobria | `src/lib/sobrias.ts` (`RECIPE`) |
| Clases de Tailwind de esos colores | `tailwind.config.js` (`pal-*`) |
| Botones, rieles, campos, alturas, rellenos, títulos | `src/components/escritorio/ui.ts` |
| Profundidad (sombras de los bloques, subir al pasar el mouse) | `src/styles/globals.css`, bloque «Profundidad de la app de escritorio» |
| Colores de los gráficos | `src/panel/components/charts/palettes.ts` |

Las secciones de la vista Trabajo (`src/panel/features/dashboard/components/`, `DatasetJoinPanel`)
usan `Block` y `ui.ts` de la app por ruta relativa, con `isDark` como prop; la web vieja de Next las sigue armando
gracias a `experimental.externalDir` en su `next.config.js`.

## 1. Colores: siempre por la paleta

La app tiene **paletas a elegir** (la de MIO y las sobrias de Ajustes → Paletas). Cada color de la interfaz
es una variable `--pal-*` que la paleta elegida reemplaza.

- **Usá `bg-pal-*` / `text-pal-*`, nunca un hex.** Un `bg-[#2e6b3a]` o `bg-[#f0e8d9]` queda fijo y rompe las
  paletas sobrias. Si hace falta un tono nuevo: variable en `:root` de `globals.css`, su receta en
  `RECIPE` de `sobrias.ts`, y se usa como `bg-[rgb(var(--pal-…))]` (así se hizo `--pal-well`) o
  con una clase en `tailwind.config.js` (el servidor de desarrollo se reinicia para verla).
- **No redefinas una variable `--pal-*` en un contenedor** (`#escritorio { --pal-… }`): pisa la de la paleta
  elegida, que se pone en `<html>`.
- Los nombres dicen el papel y no el tono: en la paleta de MIO `violet` es el verde, `lav` el jacarandá suave y
  `lime` el sol. Así las sobrias los reemplazan sin tocar una pantalla.
- La tarjeta (`bg-white`), la página (`bg-piedra`), los grises (`zinc`) y los rojos de error (`ceibo`,
  `ceibo-medio`, `ceibo-fuerte`) también son variables. Con una sobria, `.paleta-sobria` los pasa a sus
  valores neutros (blanco, `#f3f3f5`, grises sin tinte).
- Sombras: con el color de la tinta, `rgb(var(--pal-ink) / α)`, no con negro puro.

### Las paletas están aprobadas: no se tocan sin preguntar

La de MIO es "Ciudad verde", elegida el 22/12/2026 (antes, violeta y lima).

Los colores de la paleta de MIO (`:root`) y la receta de las sobrias (`RECIPE` en `src/lib/sobrias.ts`) son
los que el usuario eligió y le gustan. **No se cambian sin pedirlo y mostrarlo antes.** El 24/11/2026 se
probaron dos recetas nuevas (todo del mismo tono; cada bloque de un color distinto, más claros en oscuro) y
las dos se vieron peor, sobre todo Bosque en modo oscuro: se volvió a la receta original. Un tono nuevo que
haga falta (como `well`) se suma a la receta sin mover los demás.

### Variedad sin tocar la paleta: los tipos de bloque

La variedad sale de **qué tipo de bloque le toca a cada uno**, no de cambiar colores. Hay ocho (`Tone` en
`src/components/dashboard/blocks.tsx`), todos con variables que la paleta ya tiene: `white` y `paper` para los
gráficos; `violet`, `deep`, `lav`, `dusk`, `mute`, `ink`, `sage` y `shade` para notas y hallazgos. En Presentación
(`ResultadoMejorado.tsx`) se reparten en orden y **ningún bloque queda pegado a uno del mismo tipo** (`pick` saltea los
últimos usados: cuántos entran por fila depende de la ventana). Un bloque nuevo en esa vista elige su tipo con `pick` y avisa con
`row` cuál usó.

Los papeles de cada color (los mismos en todas las paletas):

| Variable | Papel |
|---|---|
| `violet` (+ `-strong`, `-text`, `-deep`) | acento: bloque principal, botón elegido, texto de acento |
| `lime` | la chispa: un número o un dato resaltado sobre oscuro, el botón principal. **Nunca texto sobre claro, nunca un bloque grande** (≤ 5 % de la pantalla) |
| `soft`, `soft-2…5`, `lavender…` | bloques suaves (ayuda, guía, lo secundario) |
| `night…`, `ink` | bloques oscuros y el modo oscuro |
| `surface-dark` | el bloque en modo oscuro |
| `well` | un control hundido en un bloque claro (botón secundario, riel, campo) |
| `mute` | bloques neutros |
| `sage`, `shade` (+ `-dark`) | dos bloques más de Presentación (claro y oscuro), de los colores 5.º y 6.º de cada paleta sobria; en MIO, lilas y noches que ya tiene. Sumados el 29/11/2026 a pedido, sin mover los demás |

## 2. Forma: un radio, sin píldoras

- **Dos radios y nada más:** `rounded-mio` (16 px) para bloques y rieles; `rounded-mio-sm` (≈ 10 px) para todo lo
  que se toca (botón, opción, campo, etiqueta). Un riel lleva `p-1.5` para que su esquina sea la de adentro
  más el margen.
- **Prohibido en la app:** `rounded-full` (píldoras), `border`/`border-2` en botones, tarjetas o etiquetas,
  `shadow-sm` y cualquier sombra dura (`4px 4px 0`). Las líneas finas solo separan celdas de una tabla.
- Bloques **sólidos, de color y pegados** (gap 10–12 px). Nada de tarjetas blancas con borde ni de
  texto suelto separado por líneas.

## 3. Medidas

- **Anchos, una sola regla:** las vistas de un resultado van en un `Bento` (`src/components/dashboard/Bento.tsx`): cada
  tarjeta dice su ancho cómodo en doceavos (`data-ancho`, el `span` de `Block`) y las filas se arman solas con lo
  que entra, en orden y sin huecos. En una pantalla más grande **no entran más cosas**: crecen parejo la tarjeta, su
  letra (`CIFRA`, `FRASE`, en `cqi`) y su gráfico. Ni estiradas ni apretadas. Con − y + (`ElegirTamano`) la persona
  elige: tres, dos o un gráfico por fila.
  Las pantallas que se leen o se completan van centradas, con `LECTURA`. Lo que cambia con el ancho de la tarjeta (y no
  de la ventana) va con `@container`, no con `lg:`.
- **Una tarjeta, una idea:** en Presentación, arriba van tres o cuatro tarjetas de texto (una cifra, una frase, un
  enlace) y abajo los gráficos de a dos, cada uno con su nota pegada (`mio-par`). El resto se abre al tocar
  ("Ver el detalle", "Ver de dónde sale").
- **Los controles, al lado de lo que controlan:** nada de `justify-between` en una franja de lado a lado.
- **Alturas:** 40 px dentro de un riel o una barra (`tool`, `Segmented`); 44 px un botón suelto (`soft`,
  `DANGER`, `field`); 52 px el principal (`PRIMARY`, `action`) y un riel con sus botones de 40. En una misma
  fila, todo a la misma altura.
- **Elegir adentro de una frase:** `Hueco` (`Selector.tsx`): se lee como texto y se toca para cambiarlo. Es como se arma la
  Tabla dinámica y se eligen los dos lados de Comparar. Pocas opciones a la vista: `Segmented`.
- **Rellenos de bloque:** `PAD.compact` (listas, barras), `PAD.normal`, `PAD.big` (la portada de una pantalla).
- **Títulos:** `TITLE` uno por pantalla; `HEADING` el de un bloque. Plus Jakarta Sans 800. Climate Crisis solo
  como acento corto (una cifra protagonista, una palabra), nunca en párrafos ni tablas.
- **Texto:** mínimo 11 px (etiquetas); cuerpo 14–15 px. Sin rótulos en mono mayúscula como adorno: la mono es
  para cifras, nombres de archivo y datos.
- **Contraste:** texto ≥ 4,5:1. Ojo con sol sobre verde (da ~3,9:1): sirve para cifras grandes; en tamaños
  chicos, usá la tarjeta o la tinta. El sol nunca va como texto sobre claro.

## 4. Profundidad: tres planos

1. **La página** (piedra en claro; el fondo animado en oscuro).
2. **Los bloques** (todo `rounded-mio` de primer nivel, de cualquier color): apoyados con una sombra larga y
   muy difusa, puesta en `globals.css` para toda la app. No hace falta agregarla a mano; un bloque que ya
   trae `shadow-*`, `fixed` o `absolute` (avisos, menús flotantes) queda afuera.
3. **Los controles**, hundidos en el bloque con `bg-[rgb(var(--pal-well))]` (claro) o `bg-white/[0.06–0.08]` (oscuro).
   No con el gris de la página: sobre un bloque blanco parecen un agujero.

**Relieve de los controles** (clases en `globals.css`, ya puestas en las piezas de `ui.ts`):

- Lo elegido **sube** un escalón de su riel: `mio-alza` (`ActivePill`, `tool` prendido).
- Los campos y los rieles quedan apenas **hundidos**: `mio-hundido` (`field`, `rail`).

**Vidrio solo en lo que flota**, nunca en un bloque apoyado en la página:

- menús y avisos: `glass` de `ui.ts` (`mio-vidrio`);
- el fondo de una ventana: `<Velo>`; la ventana en sí es sólida. Mientras está, el fondo animado se pausa;
- el encabezado fijo de una tabla larga: `mio-cabezal` en el `thead` (o `tfoot`), con su color en `--cabezal`.

Con transparencia reducida en la compu, todo eso queda sólido en Windows. En Mac todavía no: WebKit no reconoce
`prefers-reduced-transparency`. Por eso el vidrio es casi opaco: lo de adelante se tiene que leer igual.

Un bloque que se toca (`button`/`a` con `rounded-mio`) sube 2 px al pasar el mouse. Un bloque adentro de
otro no lleva sombra (las tarjetas anidadas son siempre un error).

## 5. Movimiento

- Corto y una vez: entradas de 200–350 ms con `--ease-out`; al apretar, `active:scale-[0.97]`.
- Todo se apaga con movimiento reducido (el de la compu y el de Ajustes, `.mio-quieto`). Con la ventana
  sin foco (`data-quieta`) se pausan el bot y el fondo, nunca una entrada: quedaría la pantalla vacía.
- Parallax solo en la landing y en la espera (`Profundidad.tsx`, en Analizando): el bot entre dos planos de celdas
  que se corren con el mouse, 22 px como mucho.
- Sin botones magnéticos, sin cursor propio.
- Es un programa de datos: cada animación muestra algo (cuánto falta, qué campo está mal, qué planillas van juntas).
  Ninguna hace esperar y ninguna está de adorno.
- Lo que tarda dice cuánto lleva: `<Barra>`, o `<Etapas>` si es un análisis (`Avance.tsx`).
- Un gráfico se dibuja siempre con `<Grafico>`: mientras carga se ve la forma del que viene, y se funden. El título y
  las referencias están desde el principio.
- Un campo mal completado se marca y dice por qué debajo: `<Campo>` y `<Motivo>` (`Campo.tsx`, `campos.ts`).
- Lo que no se deshace se confirma manteniendo apretado: `<Mantener>`.
- Los puntitos del bot (`<Puntitos>`) salen solo al terminar el informe.
- Una tabla que se ordena desliza sus filas: `useDeslizar`. Un número que cambia (al filtrar, al deshacer) corre al
  nuevo: `<Cifra>`. Una vista que reemplaza a otra entra por el lado al que se va: `<Lado>`.
- Todo se puede interrumpir: otro toque a mitad de camino sigue desde lo que se ve, nunca espera.

## 6. Palabras

- Voseo rioplatense, lenguaje de negocio. La jerga (MAPE, RMSE, R², SHAP, el nombre del modelo) va en el
  `title` o en un plegado, nunca como etiqueta ni titular.
- Títulos que dicen qué es: «Lo que viene», «Lo que se sale de lo normal», no «Proyecciones Inteligentes».
- Cifras grandes redondeadas para leer de un vistazo («± 1 M», «45,2 mil»); el valor exacto, al pasar el mouse.
- Una misma cifra se cuenta igual en todas partes y con su unidad («21 filas», «25 valores en 2 columnas»).
- Nombres de columna legibles con `pretty`/`tidy` (`columnNames.ts`); lo exportado, con el nombre real.

## 7. Antes de dar algo por terminado

- [ ] Ningún hex nuevo fuera de las excepciones de §1; probado con una paleta sobria y en modo oscuro.
- [ ] Ni `rounded-full`, ni `border` en controles, ni `shadow-sm`, ni texto de menos de 11 px.
- [ ] Alturas de una misma fila iguales (40 / 44 / 52).
- [ ] Sin jerga en etiquetas; cifras redondeadas y la misma en todas partes.
- [ ] Movimiento reducido respetado.
