import { STAGES, type Choosing, type CompareRequest, type Fields, type Opened, type Overview, type PivotRequest, type Project, type Rows, type UnionPlan } from '@/components/escritorio/desktop';

/**
 * El motor del ejemplo de la web (`/ejemplo`): contesta lo que las pantallas de la app le piden, con las
 * respuestas del motor de verdad grabadas en `public/data/ejemplo/` (`scripts/grabar_ejemplo.mjs`). No hay
 * servidor ni se calcula nada acá: lo que no está grabado se dice, y para eso está la app.
 */

/** Lo que se pide a la app de verdad: el ejemplo no lo puede hacer y la página ofrece bajarla. */
export type Falta = 'abrir' | 'guardar' | 'base' | 'compartir';

type Base = {
  version: string;
  planillas: string[];
  union: UnionPlan;
  abrir: { elegir: Choosing };
  vista: Overview;
  campos: Fields;
  porQue: Record<string, unknown>;
  proyecto: Project & { analizado: string };
  columnas: string[];
  grupos: string[];
  fechas: string[];
  comparables: string[];
};
type FilasDe = { columnas: string[]; grupos: Omit<Rows['grupos'][number], 'suma'>[]; sumas: Record<string, (number | null)[]> };
type Grabada = { error?: string };

export const SIN_FILTRO = 'Este ejemplo viene ya calculado, así que no filtra. En la app filtrás por cualquier columna de tu planilla.';
export const SIN_GRABAR = 'Eso no está en el ejemplo. En la app lo calculás con tu planilla.';

/** La clave con la que se grabó una tabla dinámica: el cálculo solo cuenta si hay un número y el período, si hay una fecha. */
export const claveTabla = (p: PivotRequest, fechas: string[]) =>
  [p.columnas, p.valor, p.valor ? p.calculo : '', fechas.includes(p.filas) || fechas.includes(p.columnas) ? p.periodo : ''].join('|');

type Opciones = {
  /** Trae un archivo de `public/data/ejemplo/`. */
  traer: (archivo: string) => Promise<any>;
  /** Avisa que se pidió algo que solo hace la app. */
  falta: (que: Falta) => void;
  /** Manda un evento a la ventana, como hace el motor (`progreso`). */
  emitir?: (evento: string, payload: unknown) => void;
  /** Cuánto se ve cada etapa al analizar otra columna, en milisegundos. */
  paso?: number;
};

/** El `invoke` del ejemplo: los mismos comandos que `desktop.ts`. */
export function motorGrabado({ traer, falta, emitir = () => undefined, paso = 90 }: Opciones) {
  const cache = new Map<string, Promise<any>>();
  const leer = <T,>(archivo: string): Promise<T> => {
    let p = cache.get(archivo);
    if (!p) {
      p = traer(archivo);
      // Si falló la conexión, se puede volver a pedir.
      p.catch(() => cache.delete(archivo));
      cache.set(archivo, p);
    }
    return p;
  };
  const base = () => leer<Base>('base.json');
  const grabada = <T,>(r: (T & Grabada) | undefined): T => {
    if (!r) throw new Error(SIN_GRABAR);
    if (r.error) throw new Error(r.error);
    return r;
  };

  /** La columna que muestra el proyecto guardado (`null` si se lo borró: abrir vuelve a preguntar qué analizar). */
  let ultima: string | null | undefined;
  let titulo: string | null = null;
  let turno = 0;

  const analisis = async (columna: string): Promise<Opened> => {
    const at = (await base()).columnas.indexOf(columna);
    if (at < 0) throw new Error(SIN_GRABAR);
    return { ...(await leer<Opened>(`analisis/${at}.json`)), titulo };
  };

  const comandos: Record<string, (args: any) => Promise<unknown> | unknown> = {
    ejemplo: async () => (await base()).planillas,
    revisar_union: async () => (await base()).union,
    abrir_varias: async () => {
      const b = await base();
      if (ultima === undefined) ultima = b.columnas[0];
      return ultima ? { listo: await analisis(ultima) } : b.abrir;
    },
    abrir_planilla: () => comandos.abrir_varias({}),
    vista_general: async () => (await base()).vista,
    campos: async () => (await base()).campos,
    analizar: async ({ columna }: { columna: string }) => {
      const id = ++turno;
      const listo = analisis(columna);
      for (const s of STAGES) {
        if (id !== turno) break;
        emitir('progreso', { etapa: s.id, avance: null });
        await new Promise((r) => setTimeout(r, paso));
      }
      const r = await listo;
      if (id === turno) ultima = columna;
      return r;
    },
    filtrar: () => {
      throw new Error(SIN_FILTRO);
    },
    tabla_dinamica: async ({ pedido }: { pedido: PivotRequest }) => {
      const b = await base();
      const tablas = await leer<Record<string, any>>(`tablas/${b.grupos.indexOf(pedido.filas)}.json`);
      return grabada(tablas[claveTabla(pedido, b.fechas)]);
    },
    comparar: async ({ columna, a, b: otro, objetivo }: Omit<CompareRequest, 'objetivo'> & { objetivo: string | null }) => {
      const b = await base();
      const pares = await leer<Record<string, any>>(`comparar/${b.comparables.indexOf(columna)}.json`);
      return grabada(pares[[a, otro, objetivo ?? ''].join('|')]);
    },
    filas: async ({ columna, valores, objetivo }: { columna: string; valores: string[]; objetivo: string }): Promise<Rows> => {
      const at = (await base()).comparables.indexOf(columna);
      if (at < 0) throw new Error(SIN_GRABAR);
      const f = await leer<FilasDe>(`filas/${at}.json`);
      const grupos = valores.flatMap((v) => {
        const i = f.grupos.findIndex((g) => g.valor === v);
        return i < 0 ? [] : [{ ...f.grupos[i], suma: f.sumas[objetivo]?.[i] ?? null }];
      });
      if (!grupos.length) throw new Error(SIN_GRABAR);
      return { columna, objetivo, columnas: f.columnas, grupos };
    },
    por_que_cambio: async ({ objetivo, comparacion }: { objetivo: string; comparacion: string }) => (await base()).porQue[`${objetivo}|${comparacion}`] ?? null,
    proyectos: async () => {
      const b = await base();
      if (ultima === undefined) ultima = b.columnas[0];
      return ultima ? [{ ...b.proyecto, titulo, analizado: ultima, saved_at: Date.now() / 1000 }] : [];
    },
    renombrar_proyecto: ({ titulo: nuevo }: { titulo: string }) => {
      titulo = nuevo || null;
    },
    borrar_proyecto: () => {
      ultima = null;
      titulo = null;
    },
    borrar_proyectos: () => comandos.borrar_proyecto({}),
    espacio_proyectos: async () => ((await comandos.proyectos({})) as unknown[]).length * 34_000,
    cancelar: () => {
      turno++;
    },
    conexiones: () => [],
    // Nada de lo que se escriba acá (servidor, usuario, contraseña) sale ni se guarda.
    guardar_conexion: () => {
      falta('base');
      throw new Error('El ejemplo no se conecta a bases: eso lo hace la app, desde tu compu.');
    },
    probar_conexion: () => comandos.guardar_conexion({}),
    carpeta_proyectos: () => '',
    carpeta_registro: () => '',
    imprimir: () => window.print(),
    buscar_actualizacion: () => null,
    'plugin:log|log': () => null,
  };

  return async (cmd: string, args: Record<string, unknown> = {}) => {
    const f = comandos[cmd];
    if (!f) throw new Error(SIN_GRABAR);
    return (await f(args)) ?? null;
  };
}
