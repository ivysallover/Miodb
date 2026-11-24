# Estilo de la app (escritorio y resultado)

Las reglas que hay que mirar **antes de tocar una pantalla** de la app de escritorio, del resultado de un
análisis (también el de la web y el compartido) o de un gráfico. La marca en general está en `BRANDING.md`;
esto es cómo se aplica dentro de la app. Si algo de acá contradice `DESIGN.md`, manda esto (y `CLAUDE.md`).

Los valores viven en código, en un solo lugar cada uno:

| Qué | Dónde |
|---|---|
| Colores (variables `--pal-*`) | `src/styles/globals.css` (`:root`) |
| Cómo los arma una paleta sobria | `src/lib/sobrias.ts` (`ACCENTS`, `SURFACES`) |
| Clases de Tailwind de esos colores | `tailwind.config.js` (`pal-*`) |
| Botones, rieles, campos, alturas, rellenos, títulos | `src/components/escritorio/ui.ts` |
| Profundidad (sombras de los bloques, subir al pasar el mouse) | `src/styles/globals.css`, bloque «Profundidad de la app de escritorio» |
| Colores de los gráficos | `dashboard-ia/frontend/src/components/charts/palettes.ts` |

## 1. Colores: siempre por la paleta

La app tiene **paletas a elegir** (la de MIO y las sobrias de Ajustes → Paletas). Cada color de la interfaz
es una variable `--pal-*` que la paleta elegida reemplaza.

- **Usá `bg-pal-*` / `text-pal-*`, nunca un hex.** Un `bg-[#7647eb]` o `bg-[#eeecf4]` queda fijo y rompe las
  paletas sobrias. Si hace falta un tono nuevo: variable en `:root` de `globals.css`, su receta en
  `SURFACES` o `ACCENTS` de `sobrias.ts`, y se usa como `bg-[rgb(var(--pal-…))]` (así se hizo `--pal-well`) o
  con una clase en `tailwind.config.js` (el servidor de desarrollo se reinicia para verla).
- **No redefinas una variable `--pal-*` en un contenedor** (`#escritorio { --pal-… }`): pisa la de la paleta
  elegida, que se pone en `<html>`.
- Excepciones toleradas: el blanco de los bloques claros (`bg-white`), la página `#f3f3f5` y los rojos de
  error/borrar (`#7a1022`, `#c2283f`), que no cambian con la paleta.
- Sombras: con el color de la tinta, `rgb(var(--pal-ink) / α)`, no con negro puro.

### Cómo se arma una paleta (teoría de color aplicada)

- **Claridad fija por papel.** Cada superficie tiene la misma claridad en todas las paletas, medida en OKLCH
  (la claridad como la ve el ojo, no la de RGB). La escalera de planos es la de MIO:

  | Papel | Claridad OKLCH |
  |---|---|
  | `ink` (lo más oscuro) | 0,15 |
  | `surface-dark` (el bloque en oscuro) | 0,185 |
  | `night-4` (el menú, la losa) | 0,20 |
  | `night-2` · `night` (bloques oscuros tintados) | 0,255 · 0,30 |
  | `soft-5…soft-3` (bloques suaves) | 0,88 → 0,95 |
  | `well` (control hundido en claro) | 0,947 |

  Por eso al cambiar de paleta la jerarquía (qué está arriba de qué) no cambia: solo el tono.
- **Tono de la paleta, poca saturación.** Las superficies toman el tono (hue) de un color de la paleta con
  saturación baja (croma 0,012–0,05): sobrias pero no grises. Nunca más saturadas que su color de origen
  (el Grafito sigue siendo gris).
- **Dos familias de tono, como el violeta y el lila de MIO.** Lo estructural (tinta, bloque, menú, control)
  sale del **acento**; los bloques suaves y los oscuros tintados (`night`, `soft`), del **segundo color**; los
  neutros (`mute`, `night-3/5`), del **tercero**. Así dos bloques vecinos de distinto papel no son del mismo
  color y la pantalla no se hace repetitiva.
- **La chispa** (`lime`, o el color 1 aclarado en una sobria) es el único color saturado y brillante: va donde
  está el número que importa, nada más.
- Todo esto vive en `src/lib/sobrias.ts` (`ACCENTS` y `SURFACES`) y lo vigila `src/test/sobrias.test.ts`.

Los papeles de cada color (los mismos en todas las paletas):

| Variable | Papel |
|---|---|
| `violet` (+ `-strong`, `-text`, `-deep`) | acento: bloque principal, botón elegido, texto de acento |
| `lime` | la chispa: un número o un dato resaltado sobre oscuro, el botón principal. **Nunca texto sobre claro, nunca un bloque grande** (≤ 5 % de la pantalla) |
| `soft`, `soft-2…5`, `lavender…` | bloques suaves (ayuda, guía, lo secundario) |
| `night…`, `ink` | bloques oscuros y el modo oscuro |
| `surface-dark` | el bloque en modo oscuro: un escalón más claro que la página para que se vea |
| `well` | un control hundido en un bloque claro (botón secundario, riel, campo) |
| `mute` | bloques neutros |

## 2. Forma: un radio, sin píldoras

- **Dos radios y nada más:** `rounded-mio` (16 px) para bloques y rieles; `rounded-mio-sm` (≈ 10 px) para todo lo
  que se toca (botón, opción, campo, etiqueta). Un riel lleva `p-1.5` para que su esquina sea la de adentro
  más el margen.
- **Prohibido en la app:** `rounded-full` (píldoras), `border`/`border-2` en botones, tarjetas o etiquetas,
  `shadow-sm` y cualquier sombra dura (`4px 4px 0`). Las líneas finas solo separan celdas de una tabla.
- Bloques **sólidos, de color, pegados y anchos** (gap 10–12 px). Nada de tarjetas blancas con borde ni de
  texto suelto separado por líneas.

## 3. Medidas

- **Alturas:** 40 px dentro de un riel o una barra (`tool`, `Segmented`); 44 px un botón suelto (`soft`,
  `DANGER`, `field`); 52 px el principal (`PRIMARY`, `action`) y un riel con sus botones de 40. En una misma
  fila, todo a la misma altura.
- **Rellenos de bloque:** `PAD.compact` (listas, barras), `PAD.normal`, `PAD.big` (la portada de una pantalla).
- **Títulos:** `TITLE` uno por pantalla; `HEADING` el de un bloque. Plus Jakarta Sans 800. Climate Crisis solo
  como acento corto (una cifra protagonista, una palabra), nunca en párrafos ni tablas.
- **Texto:** mínimo 11 px (etiquetas); cuerpo 14–15 px. Sin rótulos en mono mayúscula como adorno: la mono es
  para cifras, nombres de archivo y datos.
- **Contraste:** texto ≥ 4,5:1. Ojo con lima sobre violeta y violeta sobre lila (dan ~4,2:1): en tamaños
  chicos, usá blanco o la tinta.

## 4. Profundidad: tres planos

1. **La página** (`#f3f3f5` en claro; el fondo animado en oscuro).
2. **Los bloques** (todo `rounded-mio` de primer nivel, de cualquier color): apoyados con una sombra larga y
   muy difusa, puesta en `globals.css` para toda la app. No hace falta agregarla a mano; un bloque que ya
   trae `shadow-*`, `fixed` o `absolute` (avisos, menús flotantes) queda afuera.
3. **Los controles**, hundidos en el bloque con `bg-[rgb(var(--pal-well))]` (claro) o `bg-white/[0.06–0.08]` (oscuro).
   No con el gris de la página: sobre un bloque blanco parecen un agujero.

Un bloque que se toca (`button`/`a` con `rounded-mio`) sube 2 px al pasar el mouse. Un bloque adentro de
otro no lleva sombra (las tarjetas anidadas son siempre un error).

## 5. Movimiento

- Corto y una vez: entradas de 200–350 ms con `--ease-out`; al apretar, `active:scale-[0.97]`.
- Todo se apaga con movimiento reducido (el de la compu y el de Ajustes, `.mio-quieto`) y se pausa con la
  ventana sin foco (`data-quieta`).
- Sin botones magnéticos, sin cursor propio.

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
