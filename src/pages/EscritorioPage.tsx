import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
// Las fuentes van adentro de la app (la web las trae de Google Fonts): sin internet se ven igual y
// abrir la app no le avisa a nadie. Climate Crisis y Wellfleet ya son locales (`public/fonts`).
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import { MotionConfig } from 'framer-motion';
import { Database, FolderOpen, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useAccount } from '@/utils/useAccount';
import { TermsAcceptance } from '@/components/ui/TermsAcceptance';
import { VerifyEmail } from '@/components/ui/VerifyEmail';
import { ResultadoMejorado } from '@/components/dashboard/ResultadoMejorado';
import { ResultadoTrabajo } from '@/components/dashboard/ResultadoTrabajo';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { Fondo } from '@/components/canvas/Fondo';
import { Actualizacion } from '@/components/escritorio/Actualizacion';
import { Ajustes } from '@/components/escritorio/Ajustes';
import { Analizando } from '@/components/escritorio/Analizando';
import { Aviso } from '@/components/escritorio/Aviso';
import { Cambios } from '@/components/escritorio/Cambios';
import { Combinado } from '@/components/escritorio/Combinado';
import { Elegir } from '@/components/escritorio/Columnas';
import { Filas } from '@/components/escritorio/Filas';
import { Lado } from '@/components/escritorio/Lado';
import { Limpieza } from '@/components/escritorio/Limpieza';
import { Union } from '@/components/escritorio/Union';
import { AvisoConexion, Validacion } from '@/components/escritorio/Validacion';
import { useValidation } from '@/components/escritorio/useValidation';
import { Cuenta } from '@/components/escritorio/Cuenta';
import { Guia } from '@/components/escritorio/Guia';
import { Bases } from '@/components/escritorio/Bases';
import { Inicio } from '@/components/escritorio/Inicio';
import { Ingreso } from '@/components/escritorio/Ingreso';
import { Menu } from '@/components/escritorio/Menu';
import { Pila } from '@/components/escritorio/Pila';
import { Proyectos } from '@/components/escritorio/Proyectos';
import { Recorrido } from '@/components/escritorio/Recorrido';
import { RecorridoProyecto } from '@/components/escritorio/RecorridoProyecto';
import { TusDatos } from '@/components/escritorio/TusDatos';
import { VistaGeneral } from '@/components/escritorio/VistaGeneral';
import { Vistas, type View } from '@/components/escritorio/Vistas';
import { FileHeader, ResultHeader } from '@/components/escritorio/ResultHeader';
import { ResumenImpreso } from '@/components/escritorio/Informe';
import { Comparar } from '@/components/escritorio/Comparar';
import { ElegirFiltro, FiltroActivo } from '@/components/escritorio/Filtro';
import { TablaDinamica } from '@/components/escritorio/TablaDinamica';
import type { CompareRequest, Condition, PivotRequest } from '@/components/escritorio/desktop';
import { ExportarPdf } from '@/components/escritorio/ExportarPdf';
import { Consultar, Desactualizado, SinGuardar } from '@/components/escritorio/Recalcular';
import { Compartir } from '@/components/escritorio/Compartir';
import { useImpresion, type PrintKind } from '@/components/escritorio/useImpresion';
import { summaryOf, summaryText } from '@/components/escritorio/resumen';
import { SQLITE_EXTENSIONS, desktop, extension, inDesktop, macFrame } from '@/components/escritorio/desktop';
import { LECTURA, PRIMARY, muted, soft, surface } from '@/components/escritorio/ui';
import { useDesktop } from '@/components/escritorio/useDesktop';
import { usePreferences } from '@/components/escritorio/usePreferences';
import { useSaving } from '@/components/escritorio/useSaving';
import { useTheme } from '@/components/escritorio/useTheme';
import { ChartsOnDemand } from '@panel/components/charts/onDemand';
import { installBridge, viaBridge } from '@/components/escritorio/puente';

// En desarrollo, con `?puente`: la app desde un navegador común (ver `puente.ts`).
installBridge();

const Presentar = lazy(() => import('@/components/dashboard/Presentar'));

/**
 * La pantalla de la app de escritorio (Tauri). Primero la cuenta: ingresar (`Ingreso`), verificar el mail si
 * se creó con contraseña (`VerifyEmail`) y aceptar los términos vigentes (`TermsAcceptance`), con la misma cuenta y los mismos términos que la web. Con eso,
 * la app (`Adentro`).
 */
export const EscritorioPage: React.FC = () => {
  const theme = useTheme();
  const prefs = usePreferences();
  const { account, accept, accepting, error, leave, recheck } = useAccount('escritorio');
  const { isDark } = theme;

  // Mientras usás otra app, el MIO bot se pausa y no gasta: al volver sigue donde estaba. Es un atributo
  // y no una clase para no despertar a quienes miran las clases de <html> (el tema y la paleta).
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => (document.hasFocus() ? delete root.dataset.quieta : (root.dataset.quieta = ''));
    sync();
    window.addEventListener('focus', sync);
    window.addEventListener('blur', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('blur', sync);
      delete root.dataset.quieta;
    };
  }, []);

  // Lo que falle en la pantalla también queda en el registro de esta compu (lo de Rust ya va solo).
  useEffect(() => {
    if (!inDesktop()) return;
    const note = (message: string) => desktop.logError(message).catch(() => undefined);
    const onError = (e: ErrorEvent) => note(`pantalla: ${e.message} (${e.filename}:${e.lineno})`);
    const onRejection = (e: PromiseRejectionEvent) => note(`pantalla: ${String(e.reason?.stack || e.reason)}`);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  if (!inDesktop()) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16">
        <div className={`rounded-mio p-6 sm:p-8 ${surface(isDark)}`}>
          <h1 className="text-3xl font-extrabold tracking-[-0.035em]">Esta pantalla es de la app de escritorio.</h1>
          <p className={`mt-3 text-base ${muted(isDark)}`}>Abrila desde MIO para escritorio: ahí la planilla se analiza en tu compu, sin subirla.</p>
        </div>
      </main>
    );
  }

  // En desarrollo, por el puente: adentro sin cuenta ni validación, para probar la app entera.
  if (viaBridge()) {
    return (
      <MotionConfig reducedMotion={prefs.motion === 'reducido' ? 'always' : 'user'}>
        <Fondo kind={prefs.fondo} isDark={isDark} sober={prefs.palette === 'sobria' ? prefs.sobria : null} />
      {/* En Mac, la franja donde estaba la barra de título: los tres botones de la ventana y de donde se la arrastra. */}
      {macFrame() && <div data-tauri-drag-region aria-hidden className="fixed inset-x-0 top-0 z-[60] h-10" />}
        <div className="mio-app contents">
          <Adentro user={{ uid: 'puente', email: 'desarrollo@localhost', displayName: 'Desarrollo', metadata: {} } as User} theme={theme} prefs={prefs} onLeave={() => undefined} daysLeft={null} />
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={prefs.motion === 'reducido' ? 'always' : 'user'}>
      <Fondo kind={prefs.fondo} isDark={isDark} sober={prefs.palette === 'sobria' ? prefs.sobria : null} />
      {/* En Mac, la franja donde estaba la barra de título: los tres botones de la ventana y de donde se la arrastra. */}
      {macFrame() && <div data-tauri-drag-region aria-hidden className="fixed inset-x-0 top-0 z-[60] h-10" />}
      <div className="mio-app contents">
        {account.kind === 'cargando' && (
          <main className="flex min-h-screen w-full items-center justify-center" aria-busy="true">
            <MioPet2D mood="reposo" size={140} showShadow={false} animated />
          </main>
        )}
        {account.kind === 'afuera' && <Ingreso isDark={isDark} />}
        {account.kind === 'verificar' && (
          <main className="flex min-h-screen w-full items-center justify-center p-3">
            <VerifyEmail isDark={isDark} user={account.user} onCheck={recheck} onLeave={leave} />
          </main>
        )}
        {account.kind === 'terminos' && (
          <main className="flex h-screen w-full items-center justify-center p-3">
            <TermsAcceptance isDark={isDark} email={account.user.email} accepting={accepting} error={error} onAccept={accept} onLeave={leave} onNavigate={desktop.openWeb} />
          </main>
        )}
        {account.kind === 'adentro' && <Validada user={account.user} theme={theme} prefs={prefs} onLeave={leave} />}
      </div>
    </MotionConfig>
  );
};

/**
 * La app, con la cuenta adentro: el menú de la izquierda y, a la derecha, la pantalla elegida (inicio,
 * mis proyectos, guía, cuenta, ajustes) o la planilla abierta, con la misma vista de resultados de la
 * web (`ResultadoMejorado`). Todo pasa en esta compu; lo que hace cada parte está en
 * `src/components/escritorio/`.
 */
type Inside = { user: User; theme: ReturnType<typeof useTheme>; prefs: ReturnType<typeof usePreferences>; onLeave: () => void };

/**
 * La cuenta validada (`useValidation`): con conexión se confirma con Firebase; sin conexión vale hasta
 * una semana desde la última vez. Si no se puede usar, la pantalla que lo dice; si queda poco, el aviso.
 */
const Validada: React.FC<Inside> = (props) => {
  const { state, retry } = useValidation(props.user);
  if (state.kind !== 'ok' && state.kind !== 'aviso') return <Validacion state={state} isDark={props.theme.isDark} onRetry={retry} onLeave={props.onLeave} />;
  return <Adentro {...props} daysLeft={state.kind === 'aviso' ? state.daysLeft : null} />;
};

/** Las vistas antes del primer análisis, en el orden de la barra. */
const FIRST: View[] = ['limpieza', 'general', 'elegir', 'tabla', 'comparar'];

const Adentro: React.FC<Inside & { daysLeft: number | null }> = ({ user, theme, prefs, onLeave, daysLeft }) => {
  const { isDark, themeMode, setThemeMode } = theme;
  const d = useDesktop({ reopenLast: prefs.onOpen === 'ultimo' });
  const { phase, section } = d;
  // Qué se mira de la planilla abierta: al abrirla, toda la tabla; con un análisis listo, siempre la
  // Presentación (la que cuenta qué pasó); Trabajo, con todo a la vista, queda a un clic.
  const [view, setView] = useState<View>('general');
  const [presenting, setPresenting] = useState(false);
  const [askingPdf, setAskingPdf] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [pdfKind, setPdfKind] = useState<PrintKind>('resumen');
  useEffect(() => {
    if (phase.kind === 'eligiendo') setView('general');
    // Con el recorrido del primer proyecto, las vistas las va abriendo él.
    else if (phase.kind === 'listo' && !d.showProject) setView('presentacion');
  }, [phase.kind]);
  // Lo elegido en la tabla dinámica, en la comparación y el filtro: siguen al cambiar de vista, hasta abrir otra planilla.
  const [pivot, setPivot] = useState<PivotRequest | null>(null);
  const [comparison, setComparison] = useState<CompareRequest | null>(null);
  const [filtering, setFiltering] = useState(false);
  const opened = phase.kind === 'listo' || phase.kind === 'eligiendo' ? phase.paths.join('|') : null;
  useEffect(() => {
    if (!opened) return;
    setPivot(null);
    setComparison(null);
  }, [opened]);
  // Si algún arreglo de la limpieza puede mover un total, al abrir se empieza por revisarlos (una vez por planilla).
  const reviewed = useRef<string | null>(null);
  useEffect(() => {
    if (phase.kind !== 'eligiendo' || reviewed.current === opened) return;
    reviewed.current = opened;
    if (phase.choosing.para_revisar) setView('limpieza');
  }, [phase.kind]);
  const filter = phase.kind === 'listo' ? phase.opened.filtro ?? null : null;
  /** Cambia cuando cambia lo que se está mirando: lo que sale de la planilla se vuelve a pedir. */
  const looking = JSON.stringify(filter?.condiciones ?? null);
  const changeView = (v: View) => {
    setView(v);
  };
  // Lo principal del resultado abierto: para el resumen de una página y para el mail.
  const summary = useMemo(() => (phase.kind === 'listo' ? summaryOf(phase.result, phase.opened.cambios) : null), [phase]);
  // El nombre para guardar, sin la extensión y sin lo que no puede ir en un archivo (las barras de las fechas de un filtro).
  const saving = useSaving(phase.kind === 'listo' ? phase.result.filename.replace(/\.[a-z0-9]{2,8}(?= ·|$)/i, '').replace(/[\\/:]/g, '-') : null, () => summary && summaryText(summary, prefs.brand.empresa));
  const { printing, print } = useImpresion(saving.printed, saving.fail);
  // Cada pantalla empieza arriba (la ventana no usa el desplazamiento suave de la landing). Entre
  // llaves: en Chromium (Windows) `scrollTo` devuelve una promesa, y React la tomaría por la limpieza.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [d.section]);

  // "Ver las filas" de un hallazgo: qué columna y qué valores.
  const [rowsOf, setRowsOf] = useState<{ column: string; values: string[] } | null>(null);
  const projects = { isDark, projects: d.projects, onChoose: d.choose, onExample: d.tryExample, onOpen: d.openProject, onRemove: d.remove, onRename: d.rename };

  /** Vuelve a analizar con otro filtro; si no se puede (ninguna fila lo cumple), sigue lo de antes y lo dice. */
  const applyFilter = (conditions: Condition[]) => {
    setFiltering(false);
    d.filter(conditions).catch((e) => saving.fail(String(e?.message || e)));
  };

  /** Usa la limpieza elegida; si no se puede, sigue lo de antes y lo dice. */
  const applyCleaning = (changes: string[]) => {
    d.cleanAs(changes).then(() => setView(phase.kind === 'listo' ? 'presentacion' : 'general')).catch((e) => saving.fail(String(e?.message || e)));
  };

  /** Las vistas que cruzan datos, que no dependen de qué se analiza. */
  const explore = (target?: string | null) =>
    view === 'tabla' ? (
      <TablaDinamica request={pivot} onRequest={setPivot} target={target} version={looking} isDark={isDark} onExport={saving.exportPivot} />
    ) : (
      <Comparar request={comparison} onRequest={setComparison} target={target} version={looking} isDark={isDark} />
    );

  /** La planilla abierta: mientras se lee o analiza, qué analizar (la primera vez), si no se pudo abrir o su resultado. */
  const analysis = () => {
    if (phase.kind === 'abriendo') return <Analizando name={phase.name} progress={d.progress} since={d.since} reason={d.reason} isDark={isDark} onCancel={d.cancel} />;
    if (phase.kind === 'uniendo') {
      return <Union plan={phase.plan} choices={phase.choices} updating={phase.updating} isDark={isDark} onChange={d.setUnion} onConfirm={d.confirmUnion} onCancel={d.back} />;
    }
    if (phase.kind === 'eligiendo') {
      return (
        <>
          <FileHeader choosing={phase.choosing} isDark={isDark} onBack={d.back} />
          <Vistas views={FIRST} value={view} onChange={changeView} palette={prefs.palette} onPalette={prefs.setPalette} isDark={isDark} />
          <Lado id={view} at={FIRST.indexOf(view)}>
            {view === 'limpieza' ? <Limpieza busy={d.busy} isDark={isDark} onApply={applyCleaning} onNext={() => changeView('general')} /> : view === 'general' ? <VistaGeneral isDark={isDark} onAnalyze={d.analyzeFirst} /> : view === 'elegir' ? <Elegir choosing={phase.choosing} isDark={isDark} onAnalyze={d.analyzeFirst} /> : explore()}
          </Lado>
        </>
      );
    }
    if (phase.kind === 'consultar') return <Consultar asking={phase.asking} isDark={isDark} onQuery={d.queryAgain} onBack={d.back} />;
    if (phase.kind === 'error') {
      return (
        <section role="alert" className={`flex flex-col items-start gap-6 rounded-mio p-7 sm:flex-row sm:items-center sm:p-10 ${isDark ? 'bg-[#3a1512] text-[#ffdcd4]' : 'bg-[#fbe1da] text-ceibo-fuerte'}`}>
          <MioPet2D mood="anomalia" size={120} showShadow={false} animated />
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold tracking-[-0.035em]">{phase.base ? 'No pude traer los datos de la base.' : 'No pude abrir esta planilla.'}</h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed">{phase.message}</p>
            {phase.base ? (
              <button type="button" onClick={() => d.setSection('bases')} className={`${PRIMARY} mt-6`}>
                <Database className="h-5 w-5" aria-hidden /> Volver a tus bases
              </button>
            ) : (
              <div className="mt-6 flex flex-wrap gap-2.5">
                <button type="button" onClick={d.choose} className={PRIMARY}>
                  <FolderOpen className="h-5 w-5" aria-hidden /> {phase.project ? 'Buscar la planilla' : 'Elegir otra planilla'}
                </button>
                {/* Un proyecto guardado cuya planilla ya no está: sacarlo de la lista (la planilla no se toca). */}
                {phase.project && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = phase.project!.id;
                      d.back();
                      d.remove(id);
                    }}
                    className={`inline-flex min-h-[52px] items-center gap-2 rounded-mio-sm px-6 text-base font-bold transition-colors duration-200 cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-white/70 hover:bg-white'}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden /> Quitar de mis proyectos
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      );
    }
    if (phase.kind === 'listo') {
      const joined = phase.opened.combinado?.length > 0;
      const views: View[] = ['general', 'presentacion', 'trabajo', 'tabla', 'comparar', ...(view === 'limpieza' ? (['limpieza'] as const) : [])];
      const leftOut = joined && phase.opened.combinado.some((s) => s.tipo === 'omitido');
      return (
        <>
          <ResultHeader result={phase.result} opened={phase.opened} busy={d.reanalyzing} progress={d.progress} isDark={isDark} onCancel={d.cancel} onExport={saving.exportAs} onPdf={() => setAskingPdf(true)} onShare={() => setSharing(true)} onPresent={() => setPresenting(true)} exporting={saving.exporting} onAnalyze={d.reanalyze} onSheet={(hoja) => d.open(phase.paths.slice(0, 1), hoja)} partLabel={SQLITE_EXTENSIONS.includes(extension(phase.paths[0])) ? 'Tabla' : 'Hoja'}  onRename={(t) => phase.opened.proyecto && d.rename(phase.opened.proyecto, t)} />
          {phase.opened.desactualizado && <Desactualizado busy={d.reanalyzing} isDark={isDark} onRecalculate={d.recalculate} />}
          {phase.opened.sin_guardar && <SinGuardar why={phase.opened.sin_guardar} isDark={isDark} />}
          {filter && <FiltroActivo filter={filter} busy={d.reanalyzing} isDark={isDark} onChange={() => setFiltering(true)} onClear={() => applyFilter([])} />}
          <Vistas views={views} value={view} onChange={changeView} onFilter={filter || d.reanalyzing ? undefined : () => setFiltering(true)} palette={prefs.palette} onPalette={prefs.setPalette} isDark={isDark} />
          <Lado id={view} at={views.indexOf(view)} className="mio-entra space-y-2.5 sm:space-y-3">
            {view === 'general' && !filter && (
              <div className={`flex flex-wrap items-center justify-between gap-3 rounded-mio p-3 pl-5 ${surface(isDark)}`} data-no-print>
                <p className="text-sm font-medium">¿El total no coincide con el de tu sistema? Mirá qué arregló MIO y deshacé lo que no va.</p>
                <button type="button" onClick={() => changeView('limpieza')} className={soft(isDark)}>Revisar la limpieza</button>
              </div>
            )}
            {view === 'limpieza' ? (
              <Limpieza target={phase.result.targetCol} busy={d.reanalyzing} isDark={isDark} onApply={applyCleaning} onNext={() => changeView('presentacion')} />
            ) : view === 'general' ? (
              <VistaGeneral key={looking} isDark={isDark} onAnalyze={(column) => { d.reanalyze(column); changeView('presentacion'); }} onFilter={(columna, value) => applyFilter([...(filter?.condiciones ?? []).filter((c) => c.columna !== columna), { columna, valores: [value] }])} />
            ) : view === 'tabla' || view === 'comparar' ? (
              explore(phase.result.targetCol)
            ) : (
              <>
                {phase.opened.cambios && <Cambios changes={phase.opened.cambios} target={phase.result.targetCol ?? 'lo que se analiza'} isDark={isDark} />}
                {/* Cómo se unieron las planillas: arriba si quedó una afuera (hay que verlo); si no, al final (en Trabajo, como una sección más del índice), para que los datos aparezcan antes que las barras. */}
                {leftOut && <Combinado steps={phase.opened.combinado} isDark={isDark} onChange={d.changeUnion} />}
                {view === 'trabajo' ? (
                  <ResultadoTrabajo result={phase.result} isDark={isDark} filename={phase.result.filename} indexTop={macFrame() ? 'top-10' : 'top-3'} extraIndex={joined && !leftOut ? [{ id: 't-union', label: 'Cómo se unieron' }] : []} />
                ) : (
                  <ResultadoMejorado result={phase.result} isDark={isDark} onRows={setRowsOf} />
                )}
                {joined && !leftOut && (
                  <div id="t-union" className="scroll-mt-36">
                    <Combinado steps={phase.opened.combinado} isDark={isDark} onChange={d.changeUnion} />
                  </div>
                )}
              </>
            )}
          </Lado>
          {filtering && <ElegirFiltro current={filter?.condiciones ?? []} isDark={isDark} onApply={applyFilter} onClose={() => setFiltering(false)} />}
          {presenting && (
            <Suspense fallback={null}>
              <Presentar result={phase.result} isDark={isDark} onClose={() => setPresenting(false)} />
            </Suspense>
          )}
        </>
      );
    }
    return null;
  };

  const content = () => {
    switch (section) {
      case 'proyectos':
        return <Proyectos {...projects} />;
      case 'guia':
        return <Guia isDark={isDark} onTour={d.startTour} onExample={d.tryExample} />;
      case 'datos':
        return <TusDatos isDark={isDark} />;
      case 'bases':
        return <Bases isDark={isDark} onOpen={d.openBase} />;
      case 'cuenta':
        return <Cuenta isDark={isDark} user={user} onLeave={onLeave} />;
      case 'ajustes':
        return (
          <Ajustes
            isDark={isDark}
            themeMode={themeMode}
            onThemeMode={setThemeMode}
            zoom={prefs.zoom}
            onZoom={prefs.setZoom}
            motion={prefs.motion}
            palette={prefs.palette}
            onPalette={prefs.setPalette}
            sobria={prefs.sobria}
            onSobria={prefs.setSobria}
            fondo={prefs.fondo}
            onFondo={prefs.setFondo}
            onMotion={prefs.setMotion}
            onOpen={prefs.onOpen}
            onOnOpen={prefs.setOnOpen}
            brand={prefs.brand}
            onBrand={prefs.setBrand}
            projects={d.projects.length}
            onClearProjects={d.clearProjects}
            onTour={d.startTour}
            onGuide={() => d.setSection('guia')}
            onData={() => d.setSection('datos')}
          />
        );
      default:
        // Sin planilla abierta, el lugar del análisis es el inicio.
        return (section === 'analisis' && analysis()) || (
          <Inicio {...projects} onData={() => d.setSection('datos')} onAll={() => d.setSection('proyectos')} onGuide={() => d.setSection('guia')} onTour={d.startTour} />
        );
    }
  };

  return (
    <ChartsOnDemand.Provider value>
      <div id="escritorio" className={`flex w-full gap-3 px-3 pb-3 ${macFrame() ? 'pt-10' : 'pt-3'}`}>
        <Menu section={section} phase={phase} busy={d.busy} progress={d.progress} unseen={d.unseen} isDark={isDark} macFrame={macFrame()} onSection={d.setSection} onChoose={d.choose} onToggleTheme={(from) => setThemeMode(isDark ? 'claro' : 'oscuro', from)} />
        <main className="min-w-0 flex-1">
          {/* Cada pantalla entra apenas desde abajo; abrir una planilla, desde la derecha, y volver, desde la izquierda. El menú queda quieto. */}
          <Lado id={section} at={section === 'analisis' ? 1 : 0} className={`mio-entra space-y-2.5 sm:space-y-3 ${section === 'analisis' && opened ? '' : LECTURA}`}>
            {daysLeft != null && <AvisoConexion daysLeft={daysLeft} isDark={isDark} />}
            {content()}
          </Lado>
        </main>

        {d.dragging && (
          <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-mio bg-pal-violet/95 text-white">
            <div className="flex items-center gap-6">
              {d.dragging.length > 1 ? <Pila onAccent files={d.dragging} /> : <MioPet2D mood={d.dragging.length ? 'celebrando' : 'anomalia'} size={120} showShadow={false} animated />}
              <p className="text-4xl font-extrabold tracking-[-0.04em]">{['Ese archivo no es una planilla.', 'Soltala y la analizo.'][d.dragging.length] ?? 'Soltalas y las uno.'}</p>
            </div>
          </div>
        )}
        {rowsOf && phase.kind === 'listo' && (
          <Filas column={rowsOf.column} values={rowsOf.values} target={phase.result.targetCol ?? ''} isDark={isDark} onClose={() => setRowsOf(null)} />
        )}
        <Actualizacion isDark={isDark} />
        {saving.notice && <Aviso notice={saving.notice} isDark={isDark} onClose={saving.dismiss} />}
        {d.touring && <Recorrido isDark={isDark} onEnd={d.endTour} onExample={d.tryExample} />}
        {/* La primera planilla analizada: qué hay en cada vista, sobre los datos propios. */}
        {d.showProject && !d.touring && phase.kind === 'listo' && section === 'analisis' && !d.reanalyzing && !presenting && !filtering && <RecorridoProyecto onView={changeView} onEnd={d.endProjectTour} isDark={isDark} />}
      </div>
      {/* Afuera de #escritorio: al imprimir el resumen, la pantalla se esconde y queda él solo. */}
      {summary && <ResumenImpreso summary={summary} brand={prefs.brand} />}
      {sharing && phase.kind === 'listo' && (
        <Compartir uid={user.uid} analisis={phase.opened.analisis} nombre={phase.result.filename} columna={phase.result.targetCol ?? ''} look={{ tema: isDark ? 'oscuro' : 'claro', paleta: prefs.palette === 'sobria' ? prefs.sobria : 'marca' }} isDark={isDark} onClose={() => setSharing(false)} />
      )}
      {askingPdf && (
        <ExportarPdf
          brand={prefs.brand}
          onBrand={prefs.setBrand}
          palette={prefs.palette}
          onPalette={prefs.setPalette}
          kind={pdfKind}
          onKind={setPdfKind}
          isDark={isDark}
          onClose={() => setAskingPdf(false)}
          onExport={() => {
            setAskingPdf(false);
            print(pdfKind);
          }}
        />
      )}
      {printing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-piedra" data-no-print role="status">
          <p className="text-2xl font-extrabold tracking-[-0.03em] text-zinc-950">Preparando el PDF…</p>
        </div>
      )}
    </ChartsOnDemand.Provider>
  );
};

export default EscritorioPage;
