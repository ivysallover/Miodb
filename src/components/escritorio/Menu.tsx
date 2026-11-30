import React from 'react';
import { BookOpen, Database, UserRound, FileSpreadsheet, FolderOpen, Home, Layers, Loader2, Moon, Settings, ShieldCheck, Sun } from 'lucide-react';
import { MioPet2D } from '@/components/pet/MioPet2D';
import { ActivePill } from './ActivePill';
import { STAGES, fileName, num, type Progress } from './desktop';
import { FOCUS, slab, slabHover, slabText } from './ui';
import { originOf } from '@/lib/themeTransition';
import { MENU, type Phase, type Section } from './useDesktop';

const ICONS: Record<(typeof MENU)[number]['id'], React.FC<{ className?: string }>> = {
  inicio: Home,
  proyectos: Layers,
  bases: Database,
  guia: BookOpen,
  datos: ShieldCheck,
  cuenta: UserRound,
  ajustes: Settings,
};

/** La planilla abierta (o abriéndose), para su lugar en el menú. Si no se pudo abrir, mientras eso se mira o no se vio. */
const openedName = (phase: Phase, keepError: boolean) => {
  if (phase.kind === 'abriendo') return phase.name;
  if (phase.kind === 'error') return keepError ? 'No se pudo abrir' : null;
  if (phase.kind === 'uniendo') return `${phase.paths.length} planillas`;
  if (phase.kind !== 'listo' && phase.kind !== 'eligiendo') return null;
  const [facts, name] = phase.kind === 'listo' ? [phase.opened, phase.result.filename] : [phase.choosing, phase.choosing.nombre];
  if (phase.paths.length > 1 || (phase.kind === 'listo' && phase.opened.titulo)) return name;
  return facts.hoja ? `${fileName(phase.paths[0])} · ${facts.hoja}` : fileName(phase.paths[0]);
};

/**
 * El menú de la izquierda: arriba, abrir una planilla (⌘O, al lado del logo) y las pantallas de trabajo;
 * en el medio, la planilla abierta; abajo, la ayuda, la cuenta y los ajustes, y el cambio rápido de tema
 * claro / oscuro (se guarda; en Ajustes también está "como el sistema"). Cada pantalla, con su atajo.
 */
export const Menu: React.FC<{
  section: Section;
  phase: Phase;
  busy: boolean;
  /** Por dónde va lo que está en curso: se ve debajo del nombre, desde cualquier pantalla. */
  progress: Progress | null;
  /** Terminó mientras se miraba otra pantalla. */
  unseen: boolean;
  isDark: boolean;
  onSection: (s: Section) => void;
  onChoose: () => void;
  onToggleTheme: (from: { x: number; y: number }) => void;
  /** En Mac, debajo de la franja de los botones de la ventana (`macFrame`). */
  macFrame?: boolean;
}> = ({ section, phase, busy, progress, unseen, isDark, onSection, onChoose, onToggleTheme, macFrame = false }) => {
  const name = openedName(phase, unseen || section === 'analisis');
  const step = progress ? STAGES.findIndex((s) => s.id === progress.etapa) : -1;
  // Mientras analiza: el paso en que va (y cuánto de él, si el motor lo sabe), para seguirlo desde otra pantalla.
  const doing = busy ? (step < 0 ? 'Empezando…' : `${step + 1} de ${STAGES.length} · ${STAGES[step].label}`) : null;
  const share = busy && progress?.avance != null ? ` · ${num(progress.avance * 100)} %` : '';
  const item = (active: boolean) =>
    `relative isolate flex w-full min-h-[44px] [@media(max-height:640px)]:min-h-[36px] items-center gap-3 rounded-mio-sm px-3 text-left text-[15px] font-bold transition-colors duration-150 cursor-pointer ${FOCUS} ${active ? 'text-white' : `${slabText(isDark)} ${slabHover(isDark)}`}`;
  // Cada pantalla con su atajo: el número es su lugar en todo el menú (⌘1 a ⌘7).
  const list = (group: (typeof MENU)[number]['group']) => (
    <ul className="space-y-1 [@media(max-height:640px)]:space-y-0">
      {MENU.map((m, i) => {
        if (m.group !== group) return null;
        const Icon = ICONS[m.id];
        return (
          <li key={m.id}>
            <button type="button" onClick={() => onSection(m.id)} aria-current={section === m.id ? 'page' : undefined} className={item(section === m.id)}>
              {section === m.id && <ActivePill group="menu" />}
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="flex-1">{m.label}</span>
              <kbd className="font-mono text-[11px] font-medium opacity-60">⌘{i + 1}</kbd>
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <nav aria-label="Menú" data-no-print className={`sticky ${macFrame ? 'top-10 h-[calc(100vh-3.25rem)]' : 'top-3 h-[calc(100vh-1.5rem)]'} flex w-[232px] shrink-0 flex-col overflow-y-auto rounded-mio p-3 ${slab(isDark)}`}>
      {/* En una ventana baja (o con la app agrandada) todo se compacta; si igual no entra, el menú se desplaza por dentro. */}
      <div className="flex items-center gap-2 pb-5 pl-3 pt-1 [@media(max-height:640px)]:pb-2 [@media(max-height:640px)]:pt-0">
        <p className="flex-1 font-climate text-2xl leading-none tracking-[0.06em]">MIO</p>
        {/* El MIO bot dice en qué anda la app: trabajando mientras analiza, en reposo si no. */}
        <MioPet2D mood={busy ? 'trabajando' : 'reposo'} size={36} showShadow={false} animated />
        <button
          type="button"
          onClick={onChoose}
          disabled={busy}
          aria-label="Abrir planilla"
          title="Abrir planilla (⌘O)"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-mio-sm bg-pal-lime text-zinc-950 transition-colors duration-150 hover:bg-pal-lime-hover active:scale-[0.97] cursor-pointer disabled:opacity-50 ${FOCUS}`}
        >
          <FolderOpen className="h-[18px] w-[18px]" aria-hidden />
        </button>
      </div>
      {list('trabajo')}

      {name && (
        <div className="mt-5 [@media(max-height:640px)]:mt-2">
          <p className={`px-3 pb-1.5 text-xs font-bold ${slabText(isDark)}`}>Abierta</p>
          <button type="button" onClick={() => onSection('analisis')} aria-current={section === 'analisis' ? 'page' : undefined} className={`${item(section === 'analisis')} ${doing ? 'py-2' : ''}`} title={name}>
            {section === 'analisis' && <ActivePill group="menu" />}
            {busy ? <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin" aria-hidden /> : <FileSpreadsheet className="h-[18px] w-[18px] shrink-0" aria-hidden />}
            <span className="min-w-0 flex-1">
              <span className="block truncate">{name}</span>
              {doing && (
                <span className="block truncate text-xs font-medium opacity-75" aria-live="polite">
                  {doing}
                  <span className="font-mono tabular-nums">{share}</span>
                </span>
              )}
            </span>
            {unseen && section !== 'analisis' && (
              <span className="shrink-0 rounded-mio-sm bg-pal-lime px-1.5 py-0.5 text-[11px] font-bold text-zinc-950">{phase.kind === 'error' ? 'Ver' : 'Listo'}</span>
            )}
          </button>
        </div>
      )}

      <div className="mt-auto pt-5 [@media(max-height:640px)]:pt-2">
        {list('cuenta')}
        <button type="button" onClick={(e) => onToggleTheme(originOf(e))} aria-label={isDark ? 'Pasar a tema claro' : 'Pasar a tema oscuro'} className={`mt-1 ${item(false)}`}>
          {isDark ? <Sun className="h-[18px] w-[18px] shrink-0" aria-hidden /> : <Moon className="h-[18px] w-[18px] shrink-0" aria-hidden />}
          <span className="flex-1">{isDark ? 'Tema claro' : 'Tema oscuro'}</span>
        </button>
      </div>
    </nav>
  );
};
