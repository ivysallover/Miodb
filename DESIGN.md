# Design System: MIO v2.0 — "Minimal Hardware, Maximal Clarity"

> Complemento de `BRANDING.md` (v2). Si se contradicen, mandan `CLAUDE.md` y `BRANDING.md`.  
> Diseñado bajo los principios de Nothing Tech, Apple y Legency Media.  
> Estándares de ingeniería de diseño: Emil Kowalski & Stitch Design Taste.

---

## 1. Visual Theme & Atmosphere
* **Vibe:** Como un instrumento de metrología suiza o un equipo de alta ingeniería analógica (estilo Nothing Tech / Braun) dentro de una sala ejecutiva contemporánea.
* **Densidad:** 5/10 — Espacio editorial que respira generosamente, jerarquía quirúrgica, cero saturación.
* **Varianza:** 7/10 — Asimetría controlada; el MIO-DEV y el bot 3D actúan como anclas esculturales.
* **Movimiento:** 6/10 — Físicas de resorte fluidas (Emil Kowalski), micro-interacciones táctiles bajo 200ms, transiciones con curvas cúbicas personalizadas (`cubic-bezier(0.23, 1, 0.32, 1)`).

---

## 2. Color (regla 80 / 15 / 5)

Los colores están en `BRANDING.md` §3. Proporción en pantalla:

* **80 % neutros:** piedra, tarjeta y tinta en claro; noche en oscuro.
* **15 % verde y jacarandá suave:** bloques, lo elegido, gráficos.
* **5 % sol:** el botón principal, una cifra, los ojos del bot.

> **Prohibido:** brillos difusos de color (`box-shadow: 0 0 20px #...`).  
> **Prohibido:** usar el sol como fondo de bloques o cabeceras grandes.

---

## 3. Typography Rules
* **Display / Hero Headlines:** **Climate Crisis** (`font-climate`) con tracking cerrado y escala monumental para el H1 del Hero y rotulado de hardware. Preserva la autenticidad y el carácter distintivo de MIO frente a templates genéricos.
* **Subtítulos y Encabezados de Sección:** **Plus Jakarta Sans** (peso 700/800) con tracking `tracking-[-0.035em]` y leading compacto (`1.05` a `1.15`).
* **Cuerpo de Texto (Body):** **Plus Jakarta Sans** (peso 400/500) en `zinc-400` (dark) o `zinc-600` (light), con leading relajado (`1.6`) y ancho máximo de 68 caracteres por línea (`max-w-2xl`).
* **Telemetría, Datos & Métricas:** **JetBrains Mono** (`font-mono`) para todas las cifras, tablas, logs, z-scores ($\pm\sigma$), nombres de archivo y coordenadas.
* **Prohibido:** Inter, Roboto, Arial o tipografías de sistema estándar en contextos display.
* **Prohibido:** Climate Crisis en párrafos de lectura o tablas de datos.

---

## 4. Component Stylings & Micro-Interacciones
* **Navbar:** Split Navigation despegada (islas flotantes independientes). La isla izquierda contiene el monograma y enlaces; la isla derecha contiene el toggle de tema y el botón de acción principal.
* **Tarjetas:** Bordes ultra-finos (hairlines `border-white/[0.08]` o `border-zinc-200/80`), radio único `rounded-mio` (16 px; `rounded-mio-sm` para piezas chicas). Planas, sin sombras de desplazamiento.
* **CTA Banner:** Bloque tinta plano con `rounded-mio`; el único acento es el botón sol. Sin sombras duras.
* **Botones de Acción:** Tactilidad de resorte con escala mecánica instantánea (`active:scale-[0.97]` a 120ms).
* **Terminales de Datos:** Cabeceras oscuras técnicas con indicadores de estado LED puntuales, emulando consolas de instrumentación analógica.

---

## 5. Anti-Patterns (Banned)
1. **No emojis en la UI:** Cero emojis (`🚀`, `💡`, `🤖`). Solo iconos de línea limpios o pictogramas técnicos.
2. **No sombras borrosas pesadas:** Prohibido `shadow-xl` genérico.
3. **No 50/50 de color:** El sol nunca debe cubrir más del 5% del campo visual activo.
4. **No textos inflados:** Prohibido "magia", "revolución algorítmica" o "desata el poder". El tono es conciso, rioplatense, sobrio y pragmático.
5. **No barra de navegación fija abigarrada:** La navegación debe flotar libremente sobre el contenido.
