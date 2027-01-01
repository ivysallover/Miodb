import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeAnalysisResponse } from '@/lib/api';
import { keepPref, readPref } from '@/utils/prefs';
import { knowColumns } from '@panel/components/charts/columnNames';
import { EXTENSIONS, desktop, extension, fileName, inDesktop, isBase, type Asking, type Choosing, type Condition, type Opened, type Opening, type Pick, type Progress, type Project, type Reason, type Result, type UnionChoices, type UnionPlan } from './desktop';

/** Lo que pasa con la planilla abierta. */
export type Phase =
  | { kind: 'nada' }
  | { kind: 'abriendo'; name: string }
  /** Varias planillas, antes de analizarlas: cómo quedarían unidas y lo elegido. */
  | { kind: 'uniendo'; paths: string[]; plan: UnionPlan; choices: UnionChoices; updating: boolean }
  /** Un proyecto de una base: antes de consultarla de nuevo (puede tardar mucho), se pregunta. */
  | { kind: 'consultar'; paths: string[]; asking: Asking }
  /** Leída y limpia, la primera vez: qué analizar. */
  | { kind: 'eligiendo'; paths: string[]; choosing: Choosing; union: UnionChoices | null }
  | { kind: 'listo'; paths: string[]; opened: Opened; result: Result; union: UnionChoices | null }
  /** `base`: falló traer algo de una base (se vuelve a las bases, no a elegir un archivo). */
  /** `project`: el proyecto guardado que no se pudo abrir (para buscar la planilla o quitarlo de la lista). */
  | { kind: 'error'; message: string; base?: boolean; project?: Project };

/** Las pantallas del menú (y la del análisis abierto). */
export type Section = 'inicio' | 'proyectos' | 'guia' | 'cuenta' | 'ajustes' | 'datos' | 'bases' | 'analisis';

const GUIDE_KEY = 'mio_escritorio_guia_vista';
/** El recorrido sobre el primer proyecto que se abre (`RecorridoProyecto.tsx`). */
const PROJECT_KEY = 'mio_escritorio_proyecto_visto';
/** Sin elegir nada: todas adentro y las claves que sugiere MIO. */
const SUGGESTED: UnionChoices = { fuera: [], claves: {} };
/**
 * Las pantallas del menú, en orden: ⌘1 abre la primera, ⌘2 la segunda… Arriba, el trabajo; abajo, lo de
 * la cuenta y la ayuda.
 */
export const MENU: { id: Exclude<Section, 'analisis'>; label: string; group: 'trabajo' | 'cuenta' }[] = [
  { id: 'inicio', label: 'Inicio', group: 'trabajo' },
  { id: 'proyectos', label: 'Mis proyectos', group: 'trabajo' },
  { id: 'bases', label: 'Bases de datos', group: 'trabajo' },
  { id: 'guia', label: 'Guía', group: 'cuenta' },
  { id: 'datos', label: 'Tus datos', group: 'cuenta' },
  { id: 'cuenta', label: 'Cuenta', group: 'cuenta' },
  { id: 'ajustes', label: 'Ajustes', group: 'cuenta' },
];

const message = (e: any) => String(e?.message || e);
/** De lo que se arrastra a la ventana, lo que MIO sabe abrir. */
const sheets = (e: any): string[] => (e?.payload?.paths || []).filter((p: string) => EXTENSIONS.includes(extension(p)));

/**
 * Lo que hace la app de escritorio con la cuenta adentro: la pantalla del menú en la que se está,
 * abrir o soltar una planilla, analizar otra columna, los proyectos guardados y la guía de la primera
 * vez. El tema y las preferencias van aparte (`useTheme.ts`, `usePreferences.ts`); de ellas, acá
 * solo importa si al arrancar se abre el último proyecto (`reopenLast`).
 */
export function useDesktop({ reopenLast }: { reopenLast: boolean }) {
  const [section, setSection] = useState<Section>('inicio');
  const [phase, setPhase] = useState<Phase>({ kind: 'nada' });
  const [projects, setProjects] = useState<Project[]>([]);
  /** Las planillas que se están arrastrando sobre la ventana (`null`: ninguna; vacío: no son planillas). */
  const [dragging, setDragging] = useState<string[] | null>(null);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  /** Por qué se vuelve a analizar un proyecto guardado (`motor`: otra versión de MIO; `archivo`: la planilla cambió). */
  const [reason, setReason] = useState<Reason | null>(null);
  const [touring, setTouring] = useState(() => readPref(GUIDE_KEY) !== '1');
  const [showProject, setShowProject] = useState(() => readPref(PROJECT_KEY) !== '1');
  /** Cuándo empezó lo que está en curso: el reloj sigue bien aunque se vaya a otra pantalla y se vuelva. */
  const [since, setSince] = useState(() => Date.now());
  /** Terminó mientras se miraba otra pantalla: el menú lo marca hasta que se lo mira. */
  const [unseen, setUnseen] = useState(false);
  const busy = phase.kind === 'abriendo' || reanalyzing;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const sectionRef = useRef(section);
  sectionRef.current = section;
  useEffect(() => {
    if (section === 'analisis') setUnseen(false);
  }, [section]);
  /** Lo que estaba en curso terminó (bien o mal): si se está en otra pantalla, queda marcado en el menú. */
  const finished = () => {
    if (sectionRef.current !== 'analisis') setUnseen(true);
  };

  const reopen = useRef(reopenLast);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  /** Vuelve a leer los proyectos guardados (y los devuelve). */
  const refresh = useCallback(
    () =>
      desktop
        .projects()
        .catch((): Project[] => [])
        .then((list) => {
          setProjects(list);
          return list;
        }),
    [],
  );

  /** El resultado listo para mostrar. */
  // Con un nombre propio, el resultado se llama así en todas partes (cabecera, menú, Presentar, PDF, compartir).
  const ready = (paths: string[], opened: Opened, union: UnionChoices | null = null): Phase => {
    const result = normalizeAnalysisResponse(opened.analisis);
    if (opened.titulo) result.filename = opened.titulo;
    return { kind: 'listo', paths, opened, result, union };
  };

  /** Lo que se abrió: lo último que se miró (si estaba guardado) o, la primera vez, elegir qué analizar. */
  const arrive = (paths: string[], opening: Opening, union: UnionChoices | null = null): Phase => {
    if ('listo' in opening) return ready(paths, opening.listo, union);
    if ('consultar' in opening) return { kind: 'consultar', paths, asking: opening.consultar };
    // Antes de analizar, las columnas ya se muestran con su nombre legible.
    knowColumns(opening.elegir.columnas.map((c) => c.nombre));
    return { kind: 'eligiendo', paths, choosing: opening.elegir, union };
  };

  /**
   * Cada trabajo (leer, unir, analizar) lleva un número: si se cancela o empieza otro, lo que conteste
   * el anterior ya no se muestra.
   */
  const job = useRef(0);
  /** Adónde se vuelve si se cancela lo que está en curso. */
  const backTo = useRef<Phase>({ kind: 'nada' });

  /**
   * Hace `task` mostrando la espera (`name`) y después lo que devuelve; si falla, lo dice; si se
   * cancela, vuelve a `back`. Una sola cosa por vez: si ya hay algo en curso, se muestra eso.
   *
   * Lo que está en curso sigue aunque se vaya a otra pantalla (el motor corta solo con `cancel`): al
   * volver se ve el avance o, si terminó, el resultado.
   */
  const run = useCallback(async (name: string, task: () => Promise<Phase>, back: Phase = { kind: 'nada' }) => {
    if (busyRef.current) return setSection('analisis');
    busyRef.current = true;
    backTo.current = back;
    const id = ++job.current;
    setProgress(null);
    setReason(null);
    setSince(Date.now());
    setUnseen(false);
    setSection('analisis');
    setPhase({ kind: 'abriendo', name });
    try {
      const next = await task();
      if (id !== job.current) return;
      setPhase(next);
      finished();
      refresh();
    } catch (e) {
      if (id !== job.current) return;
      setPhase({ kind: 'error', message: message(e) });
      finished();
    }
  }, [refresh]);

  /** Varias planillas: primero se revisa cómo quedarían unidas (con `union`, o lo sugerido). */
  const review = useCallback(
    (paths: string[], union: UnionChoices | null) =>
      run(`${paths.length} planillas`, async () => ({ kind: 'uniendo', paths, plan: await desktop.reviewUnion(paths, union), choices: union ?? SUGGESTED, updating: false })),
    [run],
  );

  /**
   * Abre una planilla (en un Excel, la hoja pedida o la primera) y muestra su análisis; con varias,
   * primero la revisión de cómo se unen.
   */
  const open = useCallback(async (paths: string[], hoja?: string | null) => {
    if (paths.length > 1) {
      // Las mismas planillas de un proyecto guardado: como se unieron esa vez, sin volver a leerlas para revisar.
      const known = projectsRef.current.find((p) => p.archivos.length === paths.length && p.archivos.every((a) => paths.includes(a)));
      if (known) return run(known.name, async () => arrive(known.archivos, await desktop.openMany(known.archivos, known.union), known.union));
      return review(paths, null);
    }
    const [first] = paths;
    if (!first) return;
    await run(hoja ? `${fileName(first)} · ${hoja}` : fileName(first), async () => arrive(paths, await desktop.open(first, hoja)));
  }, [run, review]);

  const choose = useCallback(async () => open(await desktop.choose()), [open]);

  /** Trae algo de una base: si falla (el servidor no contesta, la consulta tiene un error), se dice y se vuelve a las bases. */
  const fromBase = useCallback((name: string, source: string, opening: () => Promise<Opening>) =>
    run(name, () => opening().then((o): Phase => arrive([source], o), (e): Phase => ({ kind: 'error', message: message(e), base: true }))), [run]);

  /** Trae lo elegido de una base (`name`: la conexión y la tabla) y lo abre como una planilla. */
  const openBase = useCallback((id: string, pick: Pick, name: string) =>
    fromBase(name, `base://${id}`, () => desktop.openBase(id, pick)), [fromBase]);

  /** Abre un proyecto guardado: con varias planillas, unidas como se eligió la vez anterior (sin revisar de nuevo); de una base, la vuelve a consultar. */
  const openProject = useCallback((p: Project) => {
    if (isBase(p.path)) return fromBase(p.name, p.path, () => desktop.open(p.path, p.hoja));
    // Si la planilla ya no está (se movió o se borró), el error lleva el proyecto: la pantalla ofrece quitarlo.
    const failed = (e: unknown): Phase => ({ kind: 'error', message: message(e), project: p });
    if (p.archivos.length < 2) return run(p.hoja ? `${p.name} · ${p.hoja}` : p.name, () => desktop.open(p.path, p.hoja).then((o) => arrive([p.path], o), failed));
    return run(p.name, () => desktop.openMany(p.archivos, p.union).then((o) => arrive(p.archivos, o, p.union), failed));
  }, [run, fromBase]);

  /** El ejemplo que trae la app: sus planillas unidas como sugiere MIO. */
  const tryExample = useCallback(async () => {
    const paths = await desktop.example();
    return run('el ejemplo', async () => arrive(paths, await desktop.openMany(paths)));
  }, [run]);

  /** Cambia algo de la unión que se está revisando y muestra cómo quedaría. */
  const setUnion = async (choices: UnionChoices) => {
    if (phase.kind !== 'uniendo') return;
    const { paths } = phase;
    setPhase({ ...phase, choices, updating: true });
    try {
      setPhase({ kind: 'uniendo', paths, plan: await desktop.reviewUnion(paths, choices), choices, updating: false });
    } catch (e) {
      setPhase({ kind: 'error', message: message(e) });
    }
  };

  /** Une las planillas como se eligió (cancelar vuelve a la revisión). */
  const confirmUnion = () => {
    if (phase.kind !== 'uniendo') return;
    const { paths, choices } = phase;
    const union = choices.fuera.length || Object.keys(choices.claves).length ? choices : null;
    return run(`${paths.length} planillas`, async () => arrive(paths, await desktop.openMany(paths, union), union), phase);
  };

  /** Analiza la columna elegida de lo que se acaba de leer (cancelar vuelve a elegir). */
  const analyzeFirst = (column: string) => {
    if (phase.kind !== 'eligiendo') return;
    const { paths, union, choosing } = phase;
    return run(choosing.nombre, async () => ready(paths, await desktop.analyze(column), union), phase);
  };

  /** Consulta de nuevo la base del proyecto abierto y analiza lo mismo que la última vez (cancelar vuelve a preguntar). */
  const queryAgain = () => {
    if (phase.kind !== 'consultar') return;
    const { paths, asking } = phase;
    return run(asking.nombre, async () => ready(paths, await desktop.analyze(asking.columna)), phase);
  };

  /** Recalcula lo que se está mirando con esta versión de MIO (lo guardado se calculó con otra). */
  const recalculate = () => {
    if (phase.kind === 'listo' && phase.result.targetCol) reanalyze(phase.result.targetCol);
  };

  /** Vuelve a la revisión de la unión de lo que está abierto. */
  const changeUnion = () => {
    if (phase.kind === 'listo' && phase.paths.length > 1) review(phase.paths, phase.union);
  };

  /** Deja la revisión de la unión o la elección sin analizar. */
  const back = () => {
    setPhase({ kind: 'nada' });
    setSection('inicio');
  };

  /** Vuelve a analizar lo que está abierto (sigue a la vista lo de antes mientras tanto). */
  const rework = async (task: () => Promise<Opened>) => {
    if (busy || phase.kind !== 'listo') return;
    const { paths, union } = phase;
    const id = ++job.current;
    setProgress(null);
    setSince(Date.now());
    setUnseen(false);
    setReanalyzing(true);
    try {
      const opened = await task();
      if (id !== job.current) return;
      setPhase(ready(paths, opened, union));
      finished();
      refresh();
    } catch (e) {
      if (id === job.current) throw e;
    } finally {
      if (id === job.current) setReanalyzing(false);
    }
  };

  /** Limpia lo abierto deshaciendo `changes` y lo analiza de nuevo (o, si todavía no se analizó, vuelve a elegir qué). */
  const cleanAs = (changes: string[]): Promise<void> => {
    if (phase.kind === 'eligiendo') {
      const { paths, union, choosing } = phase;
      return run(choosing.nombre, async () => arrive(paths, await desktop.cleanAs(changes, null), union), phase).then(() => undefined);
    }
    if (phase.kind !== 'listo') return Promise.resolve();
    const column = phase.result.targetCol ?? null;
    return rework(() => desktop.cleanAs(changes, column).then((o) => ('listo' in o ? o.listo : phase.opened)));
  };

  /** Analiza otra columna de lo que está abierto. */
  const reanalyze = (column: string) => rework(() => desktop.analyze(column)).catch((e) => setPhase({ kind: 'error', message: message(e) }));

  /** Se queda con parte de lo abierto (sin condiciones, con todo) y lo vuelve a analizar. Si no se puede, sigue lo de antes y avisa quien llamó. */
  const filter = (conditions: Condition[]) => {
    if (phase.kind !== 'listo') return Promise.resolve();
    const column = phase.result.targetCol ?? '';
    return rework(() => desktop.filter(conditions, column));
  };

  /**
   * Cancela lo que está en curso: el motor corta en la próxima etapa y no guarda nada. Si era otra
   * columna, queda a la vista el resultado de antes; si era abrir, se vuelve a donde se estaba (elegir
   * la columna, revisar la unión) o al inicio.
   */
  const cancel = () => {
    job.current++;
    desktop.cancel().catch(() => undefined);
    busyRef.current = false;
    if (reanalyzing) {
      setReanalyzing(false);
    } else if (phase.kind === 'abriendo') {
      setPhase(backTo.current);
      if (backTo.current.kind === 'nada') setSection('inicio');
    }
  };

  const remove = async (id: string) => {
    await desktop.remove(id).catch(() => undefined);
    refresh();
  };

  /** Le pone un nombre propio a un proyecto (vacío: vuelve el del archivo); si es el abierto, se ve al toque. */
  const rename = async (id: string, titulo: string) => {
    await desktop.rename(id, titulo);
    setPhase((p) => (p.kind === 'listo' && p.opened.proyecto === id ? ready(p.paths, { ...p.opened, titulo: titulo || null }, p.union) : p));
    refresh();
  };

  /** Borra todos los proyectos guardados (las planillas no se tocan). */
  const clearProjects = async () => {
    await desktop.clearProjects().catch(() => undefined);
    refresh();
  };

  /** Empieza el recorrido de la guía, o lo da por visto al terminarlo o saltearlo. */
  const startTour = () => {
    setTouring(true);
    // Pedido de nuevo, el del proyecto también vuelve a salir con la próxima planilla que se abra.
    keepPref(PROJECT_KEY, '');
    setShowProject(true);
  };
  const endTour = () => {
    keepPref(GUIDE_KEY, '1');
    setTouring(false);
  };
  const endProjectTour = () => {
    keepPref(PROJECT_KEY, '1');
    setShowProject(false);
  };

  // Los proyectos, el avance del análisis y soltar un archivo en cualquier parte de la ventana.
  useEffect(() => {
    if (!inDesktop()) return;
    refresh().then((list) => {
      // Una sola vez al arrancar, si se eligió en Ajustes: el último proyecto, de lo guardado.
      if (!reopen.current || !list[0]) return;
      reopen.current = false;
      openProject(list[0]);
    });
    const offs = [
      desktop.listen('progreso', (e) => setProgress(e.payload as Progress)),
      desktop.listen('motivo', (e) => setReason(e.payload as Reason)),
      desktop.listen('tauri://drag-enter', (e) => setDragging(sheets(e))),
      desktop.listen('tauri://drag-leave', () => setDragging(null)),
      desktop.listen('tauri://drag-drop', (e) => {
        setDragging(null);
        open(sheets(e));
      }),
    ];
    return () => offs.forEach((p) => p.then((off) => off()));
  }, [refresh, open, openProject]);

  // Atajos de teclado: ⌘O abre una planilla; ⌘1 a ⌘7, las pantallas del menú.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if (e.key.toLowerCase() === 'o') {
        e.preventDefault();
        if (!busyRef.current) choose();
      } else if (MENU[Number(e.key) - 1]) {
        e.preventDefault();
        setSection(MENU[Number(e.key) - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose]);

  return {
    section, setSection, phase, busy, projects, dragging, reanalyzing, progress, since, unseen, reason, touring, startTour, endTour, showProject, endProjectTour,
    open, openProject, openBase, tryExample, choose, reanalyze, recalculate, queryAgain, filter, analyzeFirst, cancel, remove, rename, clearProjects, setUnion, confirmUnion, changeUnion, back,
    cleanAs,
  };
}
