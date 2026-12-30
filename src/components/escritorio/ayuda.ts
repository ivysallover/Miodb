import type { MioPetMood } from '@/components/pet/MioPet2D';
import { MENU } from './useDesktop';
import type { View } from './Vistas';

/**
 * Lo que explica la guía, en un solo lugar: el recorrido de la primera vez (`Recorrido.tsx`) y la
 * página de ayuda (`Guia.tsx`) muestran estos mismos pasos.
 */
export const STEPS: { title: string; text: string; mood: MioPetMood }[] = [
  {
    title: 'Abrí una planilla',
    text: 'CSV, Excel, JSON, Parquet o una base SQLite (de un sistema de caja o de stock), tal como la tenés. Elegila con el botón o soltala en cualquier parte de la ventana. Si son varias (los meses del mismo reporte, o las ventas y los clientes), elegilas juntas: MIO las une. Se leen en esta compu: no se suben a ningún lado ni se modifican.',
    mood: 'reposo',
  },
  {
    title: 'Elegí qué entender',
    text: 'MIO la limpia (fechas, montos con $ y puntos de miles, celdas vacías, filas de título) y te muestra sus columnas con números, con su total y cómo se movieron mes a mes. Primero va la que sugiere: elegís cuál analizar.',
    mood: 'trabajando',
  },
  {
    title: 'Mirá lo que encontró',
    text: 'Los números clave, los gráficos, qué mueve lo que analizás, los registros que se salen de lo normal, grupos parecidos y una predicción, si los datos alcanzan para hacerla.',
    mood: 'celebrando',
  },
  {
    title: 'Cambiá lo que se analiza',
    text: 'Arriba del resultado, en "Lo que se analiza", elegís otra columna (o, en un Excel, otra hoja) y se vuelve a analizar todo con esa.',
    mood: 'trabajando',
  },
  {
    title: 'Volvé cuando quieras',
    text: 'Cada planilla queda en Mis proyectos con su análisis. Si el archivo no cambió, se abre al instante en lo último que miraste. Si cambió (por ejemplo, le sumaste el mes nuevo), MIO lo analiza de nuevo y te dice qué cambió y cómo le fue a su predicción.',
    mood: 'durmiendo',
  },
];

/** El recorrido del primer proyecto (`RecorridoProyecto.tsx`): qué se señala (`target`), qué vista se abre y qué se cuenta. */
export const PROJECT_STEPS: { title: string; text: string; target: string; view?: View }[] = [
  {
    title: 'Tu planilla, de punta a punta',
    text: 'Acá ves todas las columnas: cuánto suman, cómo se reparten y qué conviene revisar antes de sacar conclusiones.',
    target: '[data-opcion="general"]',
    view: 'general',
  },
  {
    title: 'Lo importante, contado',
    text: 'Presentación cuenta qué pasó, por qué y qué viene. Trabajo tiene lo mismo con todos los gráficos y números a la vista.',
    target: '[data-opcion="presentacion"]',
    view: 'presentacion',
  },
  {
    title: 'Preguntale a la tabla',
    text: 'La tabla dinámica se arma como una frase: "la suma de ventas por sucursal". Tocá cada palabra para cambiarla o empezá por una de las preguntas.',
    target: '[data-opcion="tabla"], [data-senal="frase"]',
    view: 'tabla',
  },
  {
    title: 'Uno contra otro',
    text: 'En Comparar elegís dos cosas, por ejemplo dos productos o dos sucursales, y ves cuál tiene más, cómo les fue mes a mes y qué las diferencia.',
    target: '[data-opcion="comparar"], [data-senal="parejas"]',
    view: 'comparar',
  },
  {
    title: 'Cambiá lo que se analiza',
    text: 'Desde acá elegís otra columna y MIO vuelve a analizar todo con esa. Este recorrido queda en Guía, por si lo querés ver de nuevo.',
    target: '[data-senal="columna"]',
  },
];

/** Qué quiere decir cada parte del resultado. */
export const PARTS: { title: string; text: string }[] = [
  { title: 'Calidad', text: 'Qué tan lista está la planilla para analizarla: bajan el puntaje las celdas vacías, las filas repetidas, tener pocas columnas con números y tener pocas filas.' },
  { title: 'Qué lo mueve', text: 'Las columnas que más acompañan a lo que analizás. Acompañar no es causar: es una pista para mirar.' },
  { title: 'Lo que se sale de lo normal', text: 'Cuentas que no cierran (un subtotal que no da cantidad × precio), negativos o ceros donde casi nunca los hay, y valores muchas veces más grandes o más chicos que los de su mismo producto en el mismo mes. Separa lo que parece un error de tipeo (10 o 100 veces lo normal) de lo que se junta en un mismo día, que puede ser real, como una promoción. Si la planilla está limpia, no marca nada.' },
  { title: 'Grupos parecidos', text: 'Filas que se parecen entre sí, armadas solas a partir de los números. Sirve para ver perfiles de clientes, productos o sucursales.' },
  { title: 'Filtrar', text: 'Mirá solo una parte (una sucursal, un trimestre) y MIO vuelve a analizar esas filas: la predicción, los gráficos y lo que exportes salen de ahí. Tu planilla y el proyecto guardado no cambian.' },
  { title: 'Tabla dinámica', text: 'Se arma como una frase ("la suma de ventas por sucursal"): tocás cada palabra para cambiarla, o empezás por una de las preguntas que trae. Las fechas se juntan por día, semana, mes, trimestre o año. La tabla se guarda en Excel o CSV.' },
  { title: 'Comparar', text: 'Elegís dos cosas, por ejemplo dos sucursales o dos marcas, y las ves frente a frente: cuál tiene más y cuánto, cómo les fue mes a mes y qué las diferencia. Se cambian tocando su nombre.' },
  { title: 'Desde la última vez', text: 'Aparece cuando la planilla cambió desde el análisis anterior: cuántas filas entraron, cuánto cambió el total, qué valores raros son nuevos y si lo que pasó cayó dentro del rango que había predicho MIO.' },
  { title: 'Tamaño de las tarjetas', text: 'Con − y +, en la barra de vistas, entran más tarjetas por fila o se ven más grandes. MIO lo recuerda.' },
  { title: 'Predicción: MIO Predict', text: 'Así predice MIO: varios modelos predicen un tramo que se esconde y gana el que menos se equivoca. Si ninguno le gana a repetir el último valor o el promedio, MIO no muestra predicción y dice por qué.' },
];

/** Los atajos de teclado (en Windows, Ctrl en lugar de ⌘). */
export const SHORTCUTS: { keys: string; text: string }[] = [
  { keys: '⌘O', text: 'Abrir una planilla' },
  ...MENU.map((m, i) => ({ keys: `⌘${i + 1}`, text: m.label })),
];
