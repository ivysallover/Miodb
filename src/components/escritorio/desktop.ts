import { normalizeAnalysisResponse } from '@/lib/api';
import { knowColumns } from '@panel/components/charts/columnNames';
import { comillas } from '@panel/components/charts/plainText';
import type { AnalysisResponseSchema, RawAnalysisResponse, VariationCompare, VariationSchema } from '@panel/types/analysis';

/**
 * El puente con la app de escritorio (Tauri): los comandos de `desktop/src-tauri/src/main.rs`, lo que
 * devuelven, y cómo se escriben los datos de un archivo en pantalla.
 */

/**
 * Extensiones que lee el motor: de texto, de Excel (`EXCEL_EXTENSIONS` en `desktop/engine/src/sheet.rs`),
 * bases SQLite, JSON y Parquet (`desktop/engine/src/formats.rs`).
 */
export const CSV_EXTENSIONS = ['csv', 'tsv', 'txt'];
export const EXCEL_EXTENSIONS = ['xlsx', 'xlsm', 'xls', 'ods'];
/** Bases SQLite: tienen tablas como un Excel tiene hojas. */
export const SQLITE_EXTENSIONS = ['sqlite', 'sqlite3', 'db', 'db3'];
const TYPED_EXTENSIONS = ['json', 'jsonl', 'ndjson', 'parquet', 'pq'];
export const EXTENSIONS = [...CSV_EXTENSIONS, ...EXCEL_EXTENSIONS, ...SQLITE_EXTENSIONS, ...TYPED_EXTENSIONS];

/** Lo que sabe la app del archivo abierto (`facts` en `main.rs`). */
type Facts = {
  bytes: number; filas_titulo: number;
  /** En un Excel: sus hojas y la que se leyó. */
  hojas: string[]; hoja: string | null;
  /** Con varias planillas: qué se hizo con cada una (`combine.rs`). */
  combinado: CombineStep[];
  /** De una base: si se cortó en el tope de filas y lo que no se pudo leer (`database.rs`). */
  base: { cortada: boolean; tope: number; avisos: string[] } | null;
};
/** Un período que la predicción de antes miraba como futuro y ahora tiene dato. */
type Checked = { fecha: string; real: number; predicho: number; abajo: number; arriba: number };
/** Lo que cambió desde el análisis anterior de la misma columna, cuando el archivo se actualizó (`changes.rs`). */
export type Changes = {
  /** Cuándo fue el análisis anterior (segundos desde 1970). */
  desde: number;
  filas: [number, number];
  total: [number, number] | null;
  /** Cuántos valores raros había y hay (`null` si ese análisis no los buscó). */
  raros: [number | null, number | null];
  raros_nuevos: number;
  prediccion: { frecuencia: string; motor: string; dentro: number; error_pct: number | null; periodos: Checked[] } | null;
};
/** Un análisis: lo que devuelve `analizar` (y abrir, si estaba guardado). */
/** `titulo`: el nombre que le puso la persona al proyecto; `proyecto`: su id (para renombrarlo); `sin_guardar`: por qué no quedó guardado. */
export type Opened = Facts & { analisis: RawAnalysisResponse; segundos: number; titulo?: string | null; proyecto?: string; guardado?: boolean; desactualizado?: boolean; sin_guardar?: string; cambios?: Changes; filtro?: ActiveFilter };
/** Una condición de un filtro (`explore::Condition`): la columna vale alguno de estos valores, o la fecha cae en este tramo. */
export type Condition = { columna: string; valores: string[] } | { columna: string; desde: string; hasta: string };
/** Lo que se está mirando, si no es toda la planilla. */
export type ActiveFilter = { condiciones: Condition[]; filas: number; filas_total: number };
/** Lo que se puede elegir de una columna (`explore::fields`): sus valores, si son pocos, o sus fechas de punta a punta. */
export type Field = { nombre: string; tipo: string; valores?: [string, number][]; desde?: string; hasta?: string };
export type Fields = { filas: number; columnas: Field[] };
/** Cómo se agrupan las fechas en una tabla. */
export type Period = 'dia' | 'semana' | 'mes' | 'trimestre' | 'anio';
/** Qué calcula una tabla. */
export type Calc = 'suma' | 'promedio' | 'maximo' | 'minimo';
/** Lo que se le pide a una tabla dinámica; sin `valor`, cuenta filas. */
export type PivotRequest = { filas: string; columnas: string; valor: string; calculo: Calc; periodo: Period };
/** Una tabla dinámica (`explore::pivot`). */
export type PivotTable = {
  filas: string; columnas: string | null; valor: string | null;
  etiquetas_filas: string[]; dias_filas: string[] | null; etiquetas_columnas: string[];
  celdas: (number | null)[][]; total_filas: (number | null)[]; total_columnas: (number | null)[]; total: number | null;
  otras_filas: number; otras_columnas: number;
};
/** Lo que se le pide a una comparación; sin `objetivo`, compara filas. */
export type CompareRequest = { columna: string; a: string; b: string; objetivo: string };
/** Los números de uno de los grupos de una comparación. */
export type CompareSide = { valor: string; filas: number; parte: number; suma: number | null; promedio: number | null; mediana: number | null; minimo: number | null; maximo: number | null };
/** Dos grupos lado a lado (`explore::compare`). */
export type Comparison = {
  columna: string; objetivo: string | null; a: CompareSide; b: CompareSide;
  tiempo: { columna: string; dias: string[]; a: (number | null)[]; b: (number | null)[] } | null;
  numeros: { nombre: string; a: CompareSide; b: CompareSide }[];
  diferencias: { columna: string; valor: string; a: number; b: number }[];
};
/** Algo que se puede analizar (`Sheet::choices`): de las numéricas, el total y la suma de cada mes, si hay fecha. */
export type Column = { nombre: string; tipo: 'numérica' | 'categórica'; distintos: number; sugerida: boolean; total?: number; meses?: number[] };
/** La planilla leída y limpia, antes del primer análisis: para elegir qué analizar. */
/** `para_revisar`: cuántos arreglos de la limpieza pueden mover un total. */
export type Choosing = Facts & { nombre: string; filas: number; n_columnas: number; calidad: number; columnas: Column[]; para_revisar: number };
/** Una columna en la vista general (`overview.rs`): según su tipo, sus números, sus fechas o sus valores más comunes. */
export type OverviewColumn = {
  nombre: string; tipo: string; vacios: number; distintos: number;
  numeros?: { min: number; max: number; promedio: number; mediana: number; desvio: number | null; suma: number; tramos: { desde: number; hasta: number; cuentas: number[] }; alejados: number; p10?: number; p25?: number; p75?: number; p90?: number; ceros?: number; negativos?: number; concentracion?: number | null } | null;
  fechas?: { desde: string; hasta: string; meses: [string, number][]; meses_vacios: string[] } | null;
  /** `lista`: `[valor, filas, suma del número principal]`, de más filas a menos. */
  valores?: { comunes: [string, number][]; resto: number; lista?: [string, number, number | null][] };
};
/** La vista general de la planilla abierta: toda la tabla, antes de elegir qué analizar. */
export type Overview = {
  filas: number; filas_originales: number; calidad: number;
  tipos: { numeros: number; fechas: number; categorias: number; textos: number; codigos: number };
  columnas: OverviewColumn[];
  relaciones: { columnas: string[]; matriz: (number | null)[][]; fuertes: { a: string; b: string; r: number }[] } | null;
  avisos: string[];
  /** Lo que se sale de lo normal en todas las filas (`problems.rs`), de lo que más filas toca a lo que menos. */
  problemas?: { columna: string; tipo: string; filas: number; texto: string }[];
  /** El número que se analizaría primero: su total y, si hay fechas, por mes y por día de la semana (de lunes a domingo). */
  principal?: { columna: string; total: number; meses?: [string, number][]; dias_semana?: number[] } | null;
};
/** Un proyecto de una base, antes de volver a consultarla: qué se miró la última vez, cuándo (segundos desde 1970) y con cuántas filas. */
export type Asking = { columna: string; desde: number; filas: number; nombre: string };
/**
 * Lo que devuelve abrir: lo último que se miró (si estaba guardado y no cambió; `desactualizado` si se
 * calculó con otra versión de MIO), qué analizar (la primera vez) o, de una base, si consultarla de nuevo.
 */
export type Opening = { listo: Opened } | { elegir: Choosing } | { consultar: Asking };
/** Lo elegido al revisar la unión (`combine::Choices`): planillas afuera y, por planilla, con qué cruzarla o `null` = no cruzarla. */
export type UnionChoices = { fuera: string[]; claves: Record<string, [string, string] | null> };
/** Una clave posible para cruzar una planilla. */
type UnionKey = { clave: string; clave_otra: string; encontradas: number; sugerida: boolean };
/** Cómo quedaría la unión (`revisar_union`). */
export type UnionPlan = {
  principal: string; filas: number; columnas: number; pasos: CombineStep[];
  archivos: {
    archivo: string; filas: number; columnas: number; apiladas: number;
    papel: 'principal' | 'cruzada' | 'sin_cruzar' | 'fuera';
    candidatas: UnionKey[]; elegida: [string, string] | null;
  }[];
};
/** Un arreglo de la limpieza (`clean::Fix`); `al_reves`: cuánto daría el total con este arreglo al revés, si lo mueve. */
export type CleaningFix = {
  id: string; tipo: 'totales' | 'repetidas' | 'iguales' | 'deducir' | 'descuento' | 'ilegibles' | 'variantes' | 'marcas' | 'lejos' | 'dia';
  columna: string | null; cuantas: number; hecho: boolean; texto: string; ejemplos: string[]; al_reves: CleaningTotal | null;
};
type CleaningTotal = { filas: number; total: number | null };
/** La limpieza para revisar (`review.rs`): el total del archivo tal cual, el de ahora y cada arreglo. `cambios`: los que están al revés de lo que hace MIO. */
export type CleaningReview = { columna: string | null; columnas: string[]; archivo: CleaningTotal; ahora: CleaningTotal; arreglos: CleaningFix[]; otros: string[]; cambios: string[] };
/** Un paso de la unión de varias planillas (`combine::Step`). */
export type CombineStep =
  | { tipo: 'apilado'; archivos: string[]; filas: number; renombradas?: { archivo: string; de: string; a: string }[] }
  | { tipo: 'cruzado'; archivo: string; clave: string; clave_otra: string; encontradas: number; columnas: string[] }
  | { tipo: 'omitido'; archivo: string; motivo: string };
/** Un proyecto guardado (`projects::Meta`). */
export type Project = {
  /** `name` es lo que se muestra: el nombre que le puso la persona (`titulo`) o, si no, el del archivo (`archivo`). */
  id: string; path: string; name: string; archivo: string; titulo?: string | null; hoja: string | null;
  /** Todos los archivos, si son varias planillas unidas (si es una sola, vacío). */
  archivos: string[];
  /** Cómo se unieron, si no fue lo sugerido. */
  union: UnionChoices | null; bytes: number; modified: number; saved_at: number;
  filas: number; columnas: number; calidad: number; analizado: string;
};
export type Result = AnalysisResponseSchema;
/** Las filas de algunos valores de una columna (`filas`, `Sheet::rows_where`): de cada valor, cuántas son, la suma de lo analizado y las primeras. */
export type Rows = { columna: string; objetivo: string; columnas: string[]; grupos: { valor: string; filas: number; suma: number | null; muestra: unknown[][] }[] };

/** Las etapas de abrir y analizar una planilla, en orden (`progress::Stage` del motor), con lo que dice la pantalla. */
export const STAGES = [
  { id: 'leyendo', label: 'Leer la planilla' },
  { id: 'limpiando', label: 'Limpiarla' },
  { id: 'graficos', label: 'Armar los gráficos' },
  { id: 'que_lo_mueve', label: 'Ver qué lo mueve' },
  { id: 'valores_raros', label: 'Buscar lo que se sale de lo normal' },
  { id: 'grupos', label: 'Armar grupos parecidos' },
  { id: 'pronostico', label: 'MIO Predict: poner a competir los modelos' },
] as const;
type StageId = (typeof STAGES)[number]['id'];
/** Por dónde va: la etapa y, si se sabe, cuánto de ella (0 a 1). */
export type Progress = { etapa: StageId; avance: number | null };
/** Por qué se vuelve a analizar un proyecto guardado. */
export type Reason = 'motor' | 'archivo' | 'base';

/** Una conexión a una base de datos guardada (`bases.rs`): sin la contraseña, que está en el llavero del sistema. */
export type Connection = {
  id?: string; nombre?: string; motor: 'postgres' | 'mysql'; servidor: string; puerto?: number | null;
  base: string; usuario: string; tope?: number;
  /** Exigir conexión cifrada: si el servidor no la ofrece, no se conecta. */
  cifrada?: boolean;
};
/** Una tabla o vista de una base, con cuántas filas tiene más o menos (`null` si la base no lo sabe). */
export type BaseTable = { esquema: string | null; nombre: string; vista: boolean; filas: number | null };
/** Qué se trae de una base: una tabla entera o una consulta propia. */
export type Pick = { tabla: string; esquema: string | null } | { consulta: string };
/** Los proyectos de una base tienen esta fuente (`bases::source`) en lugar de un archivo. */
export const isBase = (path: string) => path.startsWith('base://');

/** Dónde está publicada la web de MIO. */
export const WEB = 'https://miodb.pages.dev';

const api = () => {
  const tauri = typeof window !== 'undefined' ? (window as any).__TAURI__ : undefined;
  // Los errores del motor se leen en pantalla: con las comillas de la app.
  const invoke = (cmd: string, args?: unknown) => tauri.core.invoke(cmd, args).catch((e: unknown) => Promise.reject(typeof e === 'string' ? comillas(e) : e));
  // Hereda en lugar de copiar: Tauri cuelga los plugins (dialog, updater) como no enumerables y `{ ...tauri }` los pierde.
  return tauri && Object.create(tauri, { core: { value: { ...tauri.core, invoke } } });
};

/** Si la pantalla corre dentro de la app de escritorio. */
export const inDesktop = () => !!api();

/**
 * En Mac la ventana no tiene barra de título (`tauri.macos.conf.json`: transparente, con los tres botones
 * flotando arriba a la izquierda): la pantalla deja una franja libre arriba para ellos y para arrastrarla.
 */
export const macFrame = () => inDesktop() && /Mac/.test(navigator.userAgent);

export const desktop = {
  open: (path: string, hoja?: string | null): Promise<Opening> => api().core.invoke('abrir_planilla', { path, hoja: hoja ?? null }),
  /** Cómo quedarían unidas varias planillas (`combine.rs`), sin analizarlas. */
  reviewUnion: (paths: string[], union?: UnionChoices | null): Promise<UnionPlan> => api().core.invoke('revisar_union', { paths, union: union ?? null }),
  /** Varias planillas juntas, unidas como dice `union` (o como sugiere MIO). */
  openMany: (paths: string[], union?: UnionChoices | null): Promise<Opening> => api().core.invoke('abrir_varias', { paths, union: union ?? null }),
  /** Las conexiones a bases guardadas. */
  connections: (): Promise<Required<Connection>[]> => api().core.invoke('conexiones'),
  /** Guarda una conexión (la misma si trae `id`); la contraseña, si se escribió, va al llavero. */
  saveConnection: (conexion: Connection, contrasena: string): Promise<Required<Connection>> => api().core.invoke('guardar_conexion', { conexion, contrasena: contrasena || null }),
  removeConnection: (id: string): Promise<void> => api().core.invoke('borrar_conexion', { id }),
  /** Prueba lo escrito (sin contraseña escrita, con la guardada): la versión del servidor y si va cifrada. */
  testConnection: (conexion: Connection, contrasena: string): Promise<{ version: string; cifrada: boolean }> => api().core.invoke('probar_conexion', { conexion, contrasena: contrasena || null }),
  tables: (id: string): Promise<BaseTable[]> => api().core.invoke('tablas_de_base', { id }),
  /** Trae lo elegido de una base y lo abre como una planilla (siempre consulta: nada de la base queda guardado). */
  openBase: (id: string, eleccion: Pick): Promise<Opening> => api().core.invoke('abrir_base', { id, eleccion }),
  /** Las planillas del ejemplo que trae la app, listas para abrir. */
  example: (): Promise<string[]> => api().core.invoke('ejemplo'),
  /** Cancela lo que se esté leyendo, uniendo o analizando (no se guarda nada). */
  cancel: (): Promise<void> => api().core.invoke('cancelar'),
  /** La vista general de la planilla abierta (`vista_general`). */
  overview: (): Promise<Overview> => api().core.invoke('vista_general').then((o: Overview) => (knowColumns(o.columnas.map((c) => c.nombre)), o)),
  /** Las filas de la planilla abierta donde `columna` vale alguno de `valores`, con la suma de `objetivo`. */
  rows: (columna: string, valores: string[], objetivo: string): Promise<Rows> => api().core.invoke('filas', { columna, valores, objetivo }),
  /** Cada arreglo de la limpieza y cuánto mueve el total de `objetivo`, probando `cambios` (`null`: lo elegido hasta ahora). */
  reviewCleaning: (cambios: string[] | null, objetivo: string | null): Promise<CleaningReview> =>
    api().core.invoke('revisar_limpieza', { cambios, objetivo }).then((r: CleaningReview) => (knowColumns(r.columnas), r)),
  /** Limpia lo abierto con `cambios` y lo analiza de nuevo; sin `columna`, vuelve a lo que se puede analizar. */
  cleanAs: (cambios: string[], columna: string | null): Promise<Opening> => api().core.invoke('limpiar', { cambios, columna }),
  analyze: (columna: string): Promise<Opened> => api().core.invoke('analizar', { columna }),
  /** Se queda con las filas que cumplen `condiciones` (sin ninguna, toda la planilla) y analiza `columna`. */
  filter: (condiciones: Condition[], columna: string): Promise<Opened> => api().core.invoke('filtrar', { condiciones, columna }),
  /** Lo que se puede elegir de cada columna, sin ningún filtro. */
  fields: (): Promise<Fields> => api().core.invoke('campos').then((f: Fields) => (knowColumns(f.columnas.map((c) => c.nombre)), f)),
  /** Una tabla dinámica de lo que se está mirando. */
  pivot: (pedido: PivotRequest): Promise<PivotTable> => api().core.invoke('tabla_dinamica', { pedido }),
  /** Guarda una tabla dinámica en `path`. */
  exportPivot: (pedido: PivotRequest, formato: 'csv' | 'xlsx', path: string): Promise<void> => api().core.invoke('exportar_tabla', { pedido, formato, destino: path }),
  /** Dos valores de una columna, lado a lado, de lo que se está mirando. */
  compare: (r: CompareRequest): Promise<Comparison> => api().core.invoke('comparar', { columna: r.columna, a: r.a, b: r.b, objetivo: r.objetivo || null }),
  /** «Por qué cambió» de `objetivo` con otra comparación (`null` si con esta planilla no se puede). */
  why: (objetivo: string, comparacion: VariationCompare): Promise<VariationSchema | null> => api().core.invoke('por_que_cambio', { objetivo, comparacion }),
  projects: (): Promise<Project[]> =>
    api().core.invoke('proyectos').then((list: Project[]) => list.map((p) => ({ ...p, archivo: p.name, name: p.titulo || p.name }))),
  /** Le pone un nombre propio a un proyecto (vacío: vuelve el del archivo). */
  rename: (id: string, titulo: string): Promise<void> => api().core.invoke('renombrar_proyecto', { id, titulo }),
  remove: (id: string): Promise<void> => api().core.invoke('borrar_proyecto', { id }),
  /** El diálogo del sistema para elegir una o varias planillas (vacío si se cancela). */
  choose: async (): Promise<string[]> => {
    const picked = await api().dialog.open({ multiple: true, directory: false, filters: [{ name: 'Planillas', extensions: EXTENSIONS }] });
    return picked ? ([] as string[]).concat(picked) : [];
  },
  /** Cuánto ocupan los proyectos guardados, en bytes. */
  projectsSize: (): Promise<number> => api().core.invoke('espacio_proyectos'),
  /** Borra todos los proyectos guardados (las planillas no se tocan). */
  clearProjects: (): Promise<void> => api().core.invoke('borrar_proyectos'),
  /** El tamaño de todo lo que muestra la ventana (1 = normal). */
  setZoom: (zoom: number): Promise<void> => api().webview.getCurrentWebview().setZoom(zoom),
  /** El diálogo del sistema para elegir dónde guardar `name` (`null` si se cancela). */
  saveAs: (name: string, filters?: { name: string; extensions: string[] }[]): Promise<string | null> => api().dialog.save({ defaultPath: name, filters }),
  /** Escribe en `path` un archivo que arma la ventana (en base64). */
  writeFile: (path: string, base64: string): Promise<void> => api().core.invoke('guardar_archivo', { destino: path, datos: base64 }),
  /** Guarda la planilla abierta, limpia, en `path` (CSV o Excel). */
  exportData: (formato: 'csv' | 'xlsx', path: string): Promise<void> => api().core.invoke('exportar', { formato, destino: path }),
  /** El diálogo de impresión del sistema con lo que muestra la ventana (desde ahí, "Guardar como PDF"). */
  print: (): Promise<void> => api().core.invoke('imprimir'),
  /** La carpeta donde la app guarda los proyectos. */
  projectsFolder: (): Promise<string> => api().core.invoke('carpeta_proyectos'),
  /** La carpeta del registro de errores de esta compu. */
  logFolder: (): Promise<string> => api().core.invoke('carpeta_registro'),
  /** Anota un error de la pantalla en el registro de esta compu (nivel 5 = error, `tauri-plugin-log`). */
  logError: (message: string): Promise<void> => api().core.invoke('plugin:log|log', { level: 5, message }),
  /** Muestra un archivo o carpeta en el Finder (o el explorador de archivos). */
  reveal: (path: string): Promise<void> => api().opener.revealItemInDir(path),
  /**
   * Entra con Google en el navegador de la compu (`google.rs`); devuelve la credencial. La página de
   * ingreso la sirve la app; mientras se desarrolla, la de este mismo servidor.
   */
  google: (): Promise<string> =>
    api().core.invoke('ingresar_con_google', { pagina: location.protocol.startsWith('http') ? `${location.origin}/escritorio/google` : null }),
  /** Abre una página de MIO en la web (por ejemplo, la de arrepentimiento) en el navegador. */
  openWeb: (path: string): Promise<void> => api().opener.openUrl(`${WEB}${path}`),
  /** La versión nueva de la app y qué trae, si hay una publicada (`null` si no, o sin conexión). */
  checkUpdate: (): Promise<{ version: string; novedades: string | null } | null> => api().core.invoke('buscar_actualizacion'),
  /** Baja e instala la versión nueva y vuelve a abrir la app. */
  update: (): Promise<void> => api().core.invoke('actualizar'),
  /** La versión de la app (`desktop/src-tauri/tauri.conf.json`). */
  version: (): Promise<string> => api().app.getVersion(),
  /** Escucha un evento de la ventana; devuelve cómo dejar de escucharlo. */
  listen: (event: string, fn: (e: any) => void): Promise<() => void> => api().event.listen(event, fn),
};

export const fileName = (path: string) => path.split(/[\\/]/).pop() || path;
export const folderOf = (path: string) => path.slice(0, Math.max(0, path.length - fileName(path).length - 1));
export const extension = (path: string) => (path.split('.').pop() || '').toLowerCase();
export const num = (n: number, d = 0) => n.toLocaleString('es-AR', { maximumFractionDigits: d, minimumFractionDigits: d });
/**
 * Un número corto, como se escribe acá: 57,7 mil · 151,9 M · 42,4 mil M (miles de millones). A mano y
 * no con `notation: 'compact'`, porque cada navegador abrevia distinto (WebKit escribía "42,4k M").
 */
export const compact = (n: number) => {
  const a = Math.abs(n);
  const f = (v: number, unit: string) => `${v.toLocaleString('es-AR', { maximumFractionDigits: 1 })} ${unit}`;
  if (a >= 1e9) return f(n / 1e9, 'mil M');
  if (a >= 1e6) return f(n / 1e6, 'M');
  if (a >= 1e4) return f(n / 1e3, 'mil');
  // Con el punto de miles siempre (6.827), no según el navegador.
  return n.toLocaleString('es-AR', { maximumFractionDigits: a >= 100 ? 0 : 1, useGrouping: 'always' } as unknown as Intl.NumberFormatOptions);
};
export const size = (bytes: number) => (bytes < 100_000 ? `${num(Math.max(1, bytes / 1000))} KB` : `${num(bytes / 1e6, 1)} MB`);

/** Hace cuánto, en palabras ("recién", "hace 5 min", "hace 2 d"), de un momento en segundos. */
export const ago = (secs: number) => {
  const min = Math.round((Date.now() / 1000 - secs) / 60);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`;
};
