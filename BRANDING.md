# BRANDING DE MIO (v3, octubre 2026): GUÍA DE IDENTIDAD, DISEÑO & HARDWARE

> **DOCUMENTO OFICIAL PARA AGENTES Y DESARROLLADORES**  
> Este archivo define el sistema de diseño, la paleta de colores, la tipografía, la estética visual, la identidad sonora, las especificaciones de **THE MIO DEVICE** (MIO-DEV 01) y la extensión de diseño a la suite completa de analítica (**MIO Dashboard & AutoML Engine**). Todo agente o desarrollador que genere interfaces, componentes, shaders, copys o páginas debe alinearse estrictamente con esta guía.

---

## 1. ESENCIA & MANIFIESTO DE MARCA

* **Nombre de Marca:** **MIO**
* **Qué es:** MIO lee tu planilla de Excel o CSV y te dice qué pasó, qué se salió de lo normal, qué viene y por qué. En castellano, sin escribir código.
* **Para quién:** dueños y dueñas de pymes sin equipo de datos; después, empresas chicas y particulares.
* **Acción principal:** probar con la propia planilla, con una cuenta gratis; sin cuenta se ve un ejemplo ya analizado.
* **Manifiesto:** *"Tus planillas ya saben qué va a pasar."*
* **Voz:** rioplatense (voseo), directa, de oficio. Lenguaje de negocio primero; lo técnico (modelos, métricas) va como respaldo plegado, nunca como titular.
* **Honestidad:** toda cifra es real o está rotulada como demostración. Si MIO no puede predecir o explicar, lo dice ("Sin predicción esta vez"); nunca rellena con un número inventado. Sin testimonios, clientes ni precios que no existan.
* **Hecho en:** Rosario, Santa Fe, Argentina, por Tadeo Muñoz Garcés y Milena Abraham.

---

## 2. FILOSOFÍA VISUAL v3: "BLOQUES SÓLIDOS, DATOS CLAROS"

Reemplaza a la v2 ("Editorial dither"). Lo que quedó de la v2: el radio único y un solo color de chispa. Desde diciembre de 2026 los colores son los de "Ciudad verde" (§3).

* **Superficies:** bloques llenos de color (verde, jacarandá suave, tinta, tarjeta), con esquinas redondeadas (`rounded-mio`, 16 px), **sin bordes**, pegados entre sí con muy poco aire (bento). Ocupan casi todo el ancho.
* **Lo que NO es MIO:**
  * No es brutalismo: nada de marcos negros, esquinas rectas en contenedores grandes ni sombras duras.
  * No son tarjetas blancas genéricas con borde y sombra.
  * No es texto "en el aire" separado por líneas finas.
  * Sin botones magnéticos ni cursor personalizado. Sin texto que se "desencripta" con símbolos.
* **Jerarquía:** primero la respuesta en palabras (hallazgos), después el gráfico que la respalda, al final el detalle plegado.
* **Variedad:** cada sección tiene una forma propia; no repetir "chip + título + tarjetas".
* **El hilo:** la página es una planilla. Grilla de celdas muy tenue de fondo, números de fila a la izquierda en la landing, y la celda actual marcada en la esquina.
* **Dither:** solo en el MIO bot del hero (en vivo) y en texturas oscuras de fondo. No se usa para ilustrar datos que hay que leer.
* **Movimiento:** una entrada limpia por elemento, una sola vez. Las secciones fijadas avanzan con el scroll. Al pasar el mouse por un dato, el elemento se levanta apenas y muestra su valor exacto. Todo se apaga con `prefers-reduced-motion`.
* **Rendimiento:** nada a pantalla completa que se redibuje siempre. En celular no se carga 3D.

---

## 3. PALETA OFICIAL: "CIUDAD VERDE"

Sale de Rosario: la piedra del Monumento, el verde de los parques, el jacarandá en flor, el lapacho, el ceibo y el sol. Son colores inspirados en la ciudad, nunca literales: nada de escudos ni de combinaciones de bandera.

Los valores están una sola vez en el código, en `src/styles/globals.css`. Tailwind los lee de ahí.

### A. Marca

| Color | Hex | Clase | Uso |
| :--- | :--- | :--- | :--- |
| Verde | `#2E6B3A` | `verde` | Acento principal: bloques, botón principal de la web, lo elegido |
| Verde texto | `#245A2F` | `verde-fuerte` | Texto chico en verde sobre claro |
| Jacarandá | `#6E46B8` | `jacaranda` | El bot MIO y la frase de acento |
| Jacarandá suave | `#E8E0F7` | `jacaranda-suave` | Bloques claros de contraste |
| Sol | `#F3C13A` | `sol` | La chispa: ojos del bot, una cifra sobre oscuro, el botón principal de la app. Nunca texto sobre claro |
| Lapacho | `#DB7192` | `lapacho` | Acento puntual y gráficos |

### B. Superficies

| Color | Hex | Clase | Uso |
| :--- | :--- | :--- | :--- |
| Piedra | `#F5EDDF` | `piedra` | La página en claro |
| Tarjeta | `#FDF8EF` | `white` | Bloques claros |
| Tinta | `#1B1F1A` | `tinta` | Texto y bloques oscuros |
| Noche | `#0C100C`, `#161C16`, `#212A22` | `noche`, `noche-tarjeta`, `noche-alta` | Página, bloques y realces en oscuro |

### C. Datos

* **Gráficos:** `#2E6B3A`, `#7A6FBF`, `#DB7192`, `#6BC0E6`, `#F3D030`, en ese orden (`src/panel/components/charts/palettes.ts`).
* **Ceibo `#C8372D`:** solo para lo que está mal: errores, borrar, valores fuera de lo normal.
* **Paletas sobrias:** las seis de Ajustes no cambian con la marca.

---

## 4. TIPOGRAFÍA & JERARQUÍA EDITORIAL

Las cuatro fuentes son fijas; no se cambian.

* **Plus Jakarta Sans** (800, tracking apretado): titulares y texto. Es la voz principal, porque se lee bien en grande.
* **Climate Crisis:** solo como acento. Una frase corta dentro de un titular, números gigantes de sección, el logotipo y los monogramas. Nunca un titular entero ni un párrafo (en tamaño grande pierde legibilidad).
* **JetBrains Mono:** etiquetas, cifras, tablas y datos. Números tabulares.
* **Wellfleet:** rotulado de la consola MIO-DEV.
* **Formato de números:** es-AR (`138.116`, `13,5 %`), en pesos cuando es plata.

---

## 5. SISTEMA DEL DASHBOARD (`/dashboard`)

Dos vistas del mismo resultado, con un selector en el encabezado: **Trabajo** y **Presentación**. Las dos leen de `src/components/dashboard/insights.ts`, así que nunca se contradicen.

* **Trabajo** (para quien sabe leer gráficos): tira de números clave, índice fijo de secciones, todos los gráficos en grilla pareja, métricas técnicas a la vista, tabla de valores raros y descarga de cada gráfico (imagen o datos).
* **Presentación** (para el jefe o una charla): hallazgos (hasta 3, en bloques de color con su cifra) → qué viene → cada gráfico con su nota al lado → para revisar → qué hacer ahora → qué hizo MIO con la planilla → chat.
* **La nota de cada gráfico va llena:** la frase, la cifra grande, "Qué mirar" (una oración), un ranking corto y los datos de apoyo. Si el gráfico no da para tanto, el bloque se achica; nunca queda aire.
* **Versión corta:** Presentación y Presentar muestran solo los 6 gráficos con más para contar (los "casi no hay diferencia" quedan últimos); el resto se abre con un botón.
* **Copiar resumen:** hallazgos y próximos pasos en texto plano, para pegar en WhatsApp o un mail.
* **Texto del motor:** títulos y subtítulos pasan por `charts/plainText.ts` (acentos, sin guiones bajos, coma decimal) antes de mostrarse.
* **Antes del resultado:** una sola pregunta ("¿Qué querés entender?") con el detalle de columnas plegado; la espera muestra los pasos del trabajo, sin porcentajes simulados.
* **Datos de ejemplo:** medio año de ventas diarias de un comercio inventado, siempre igual, con fechas día/mes/año.
* **Presentar:** botón del encabezado. Pantalla completa, una idea por pantalla, flechas o espacio para avanzar, Esc para salir.
* **Encabezado único:** archivo, selector de vista, Presentar, Exportar (PDF y PowerPoint con los gráficos, datos limpios), Copiar resumen y Guardar.
* **Hallazgos y próximos pasos:** se arman solo con datos que existen. Hay tendencia solo si hay una serie real en el tiempo; hay "diferencia entre grupos" solo si supera el 5 %; "acierta N de cada 10" solo si el backend midió el error.
* **Gráficos:** sin contornos negros, ejes finos, barras desde cero, números con coma decimal y los decimales justos para distinguir valores. Al pasar el mouse, el elemento se levanta y muestra su valor exacto.
* **Scroll:** la rueda siempre mueve la página; el zoom de un gráfico pide Ctrl/Cmd.
* **Lenguaje:** "valores fuera de lo normal" en vez de anomalías, "qué pesó más" en vez de SHAP, "¿qué querés predecir?" en vez de target. Los nombres de columna se muestran sin guiones bajos.
* **Chat:** "Preguntale a MIO", en bloque tinta, con preguntas sugeridas. Pasa siempre por el backend; el navegador no maneja claves.
* **Datos reales:** nunca mostrar valores de relleno (filas, modelo) cuando el registro no los trae.

---

## 6. EL DISPOSITIVO FÍSICO: "THE MIO DEVICE" (MIO-DEV 01)

El **MIO Device** es el corazón icónico de la marca: una consola de hardware portátil de ingeniería que ejecuta **MIO OS v2.6 // AUTOML**:

* **Chasis:** Policarbonato jacarandá satinado (`#6E46B8`) con línea de partición perimetral negra.
* **Perilla Jog Dial:** Cilindro de aluminio estriado CNC maquinado para rotar y explorar datasets.
* **Pantalla OLED:** Pantalla curva oscura (`#1A1424`) con scanlines sutiles y animación de barrido durante inferencias.
* **Controles Táctiles:** Cruceta D-PAD basculante en 3D, Botón A (sol `#F3C13A`, avanzar), Botón B (jacarandá profundo, retroceder), SELECT (horizonte temporal) y START (ejecutar AutoML).
* **Switch de Encendido (PWR):** Switch mecánico deslizable con LED esmeralda nominal (`#10b981`) o ámbar en standby.
* **Identidad Sonora (Web Audio API):** Clics analógicos generados en tiempo real mediante osciladores Web Audio sin latencia ni dependencias de audio externas.

---

## 7. CUMPLIMIENTO LEGAL & ARQUITECTURA DE FLUJO

MIO procesa datos de negocio sensibles y exige una política de transparencia y consentimiento explícito:

1. **Rosario, Argentina en el Footer:**
   * Todo footer institucional debe indicar: *"Rosario, Santa Fe, Argentina"* y los nombres de los fundadores (*Tadeo Muñoz Garcés & Milena Abraham*).
2. **Consentimiento Pre-Upload (Legal & Data Modals):**
   * Antes de que el usuario envíe archivos al endpoint del backend, la UI debe desplegar un modal de confirmación informando que el procesamiento se realiza en memoria, sin almacenar datos personales de terceros de forma permanente.
3. **Páginas Legales Dedicadas:**
   * `/terminos` — Términos y Condiciones del Servicio.
   * `/privacidad` — Política de Privacidad y Tratamiento de Datos.
   * `/cookies` — Política de Cookies y consentimiento de sesión.

---

## 8. LO QUE MIO NO ES

1. **No es genérico ni "vibecodeado":** sin emojis en la interfaz, sin frases infladas ("magia", "revolución", "en segundos"), sin tres tarjetas iguales en fila.
2. **No es brutalista** ni de líneas finas con texto suelto (ver sección 2).
3. **No promete lo que no puede respaldar:** sin tiempos, precisiones ni clientes inventados.
4. **No esconde la acción:** siempre hay a mano un "Probar con mi planilla".
5. **No expone secretos:** ninguna clave en el código ni en variables `VITE_`.

---

## 9. LOGOTIPO & MARCAS GRÁFICAS

* **Isotipo / Monograma:** Letra **`M`** mayúscula, geométrica, de trazo grueso e inclinación dinámica hacia adelante (cursiva arquitectónica), cortada con precisión en su vértice central. En sol sobre verde.
* **Logo en la barra de navegación:** la palabra **`MIO`** en Climate Crisis con un punto sol.
* **Favicon e ícono de la app:** la M en sol sobre verde (`public/favicon.svg`, `desktop/src-tauri/icons/`).

---

*Fin del documento de Branding de MIO. Consérvese como referencia permanente de diseño e identidad para todos los agentes del proyecto.*
