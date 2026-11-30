import React, { useState } from 'react';
import { ArrowDown, ArrowUp, FolderSearch, Pencil, Trash2 } from 'lucide-react';
import { ago, desktop, extension, fileName, folderOf, isBase, num, type Project } from './desktop';
import { Renombrar } from './Renombrar';
import { FOCUS, muted, track } from './ui';

/** Cómo se puede ordenar la tabla: cada columna con datos ordena por lo suyo. */
export const SORTS = {
  nombre: { label: 'Planilla', by: (a: Project, b: Project) => a.name.localeCompare(b.name, 'es') },
  filas: { label: 'Filas', by: (a: Project, b: Project) => b.filas - a.filas },
  calidad: { label: 'Calidad', by: (a: Project, b: Project) => b.calidad - a.calidad },
  recientes: { label: 'Guardado', by: (a: Project, b: Project) => b.saved_at - a.saved_at },
};
export type Sort = keyof typeof SORTS;

/** Una fila: se abre al tocarla; a la derecha, renombrarla, mostrarla en su carpeta o quitarla (con confirmación). */
const Row: React.FC<{ p: Project; index: number; isDark: boolean; onOpen: () => void; onRemove: () => void; onRename?: (titulo: string) => void }> = ({ p, index, isDark, onOpen, onRemove, onRename }) => {
  const [confirming, setConfirming] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const many = p.archivos.length > 1;
  // De una base: el nombre ya dice la tabla, y no hay carpeta que mostrar.
  const base = isBase(p.path);
  const icon = `rounded-mio-sm p-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer ${FOCUS} ${isDark ? 'hover:bg-white/10' : 'hover:bg-white'}`;
  const cell = 'px-3 py-3.5 align-middle';
  return (
    <tr
      onClick={onOpen}
      className={`mio-rise group cursor-pointer transition-colors duration-150 ${isDark ? 'hover:bg-pal-violet/15' : 'hover:bg-pal-soft-2'} [&>td:first-child]:rounded-l-mio-sm [&>td:last-child]:rounded-r-mio-sm`}
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
    >
      <td className={`${cell} max-w-0`}>
        {renaming && onRename ? (
          <Renombrar value={p.titulo ?? ''} placeholder={p.archivo} onSave={onRename} onDone={() => setRenaming(false)} isDark={isDark} className="min-h-[40px] text-[15px] font-extrabold" />
        ) : (
        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} className={`flex min-w-0 max-w-full items-center gap-2.5 rounded-mio-sm text-left ${FOCUS}`}>
          <span className={`w-12 shrink-0 rounded-mio-sm py-0.5 text-center font-mono text-[11px] font-bold uppercase ${isDark ? 'bg-pal-violet/30 text-pal-soft-5' : 'bg-pal-violet/12 text-pal-violet-text'}`} title={many ? `${p.archivos.length} planillas unidas` : undefined}>
            {base ? 'base' : many ? `${p.archivos.length} arch` : extension(p.path)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-extrabold tracking-[-0.01em]">
              {p.name}
              {p.hoja && !base && <span className={`font-semibold ${muted(isDark)}`}> · {p.hoja}</span>}
            </span>
            <span className={`block truncate text-[12px] ${muted(isDark)}`} title={many ? p.archivos.join('\n') : base ? undefined : p.path}>
              {base ? 'Base de datos: se consulta al abrir' : many ? p.archivos.map(fileName).join(' · ') : p.titulo ? `${p.archivo} · ${folderOf(p.path)}` : folderOf(p.path)}
            </span>
          </span>
        </button>
        )}
      </td>
      <td className={`${cell} text-right font-mono text-[14px] tabular-nums`}>{num(p.filas)}</td>
      <td className={`${cell}`}>
        <span className="flex items-center gap-2.5">
          <span className="w-7 text-right font-mono text-[14px] tabular-nums">{p.calidad}</span>
          <span className={`hidden h-1.5 w-16 overflow-hidden rounded-full md:block ${track(isDark)}`} aria-hidden>
            <span className="block h-full rounded-full bg-pal-violet" style={{ width: `${p.calidad}%`, opacity: p.calidad >= 80 ? 1 : p.calidad >= 55 ? 0.7 : 0.45 }} />
          </span>
        </span>
      </td>
      <td className={`${cell} hidden max-w-0 truncate text-[14px] font-semibold xl:table-cell`}>{p.analizado.replace(/_/g, ' ')}</td>
      <td className={`${cell} hidden whitespace-nowrap text-[13px] md:table-cell ${muted(isDark)}`}>{ago(p.saved_at)}</td>
      <td className={`${cell} text-right`} onClick={(e) => e.stopPropagation()}>
        {confirming ? (
          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold">
            <button type="button" onClick={onRemove} className={`rounded-mio-sm bg-[#7a1022] px-3 py-1.5 text-white cursor-pointer ${FOCUS}`}>Quitar</button>
            <button type="button" onClick={() => setConfirming(false)} className={`rounded-mio-sm px-3 py-1.5 cursor-pointer ${FOCUS} ${isDark ? 'bg-white/10' : 'bg-white'}`}>No</button>
          </span>
        ) : (
          <span className="inline-flex items-center gap-0.5">
            {onRename && (
              <button type="button" onClick={() => setRenaming(true)} aria-label={`Renombrar ${p.name}`} title="Ponerle otro nombre (el archivo no cambia)" className={icon}>
                <Pencil className="h-4 w-4" aria-hidden />
              </button>
            )}
            {!base && (
              <button type="button" onClick={() => desktop.reveal(p.path)} aria-label={`Mostrar ${p.name} en su carpeta`} title="Mostrar en la carpeta" className={icon}>
                <FolderSearch className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button type="button" onClick={() => setConfirming(true)} aria-label={`Quitar ${p.name} de los proyectos`} title="Quitar de los proyectos (tu archivo no se toca)" className={icon}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </span>
        )}
      </td>
    </tr>
  );
};

/**
 * Los proyectos como lo que son, planillas: una tabla con lo que importa de cada una. Con `sort`, las
 * columnas con datos ordenan al tocarlas. La usan el inicio (los últimos) y "Mis proyectos" (todos).
 */
export const ProjectsTable: React.FC<{
  projects: Project[];
  isDark: boolean;
  onOpen: (p: Project) => void;
  onRemove: (id: string) => void;
  onRename?: (id: string, titulo: string) => void;
  sort?: Sort;
  onSort?: (s: Sort) => void;
}> = ({ projects, isDark, onOpen, onRemove, onRename, sort, onSort }) => {
  const head = (label: string, key?: Sort, align = 'text-left') => {
    const active = key && sort === key;
    const Arrow = key === 'nombre' ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={active ? (key === 'nombre' ? 'ascending' : 'descending') : undefined} className={`whitespace-nowrap px-3 pb-2 text-[12px] font-bold ${align} ${muted(isDark)}`}>
        {key && onSort ? (
          <button type="button" onClick={() => onSort(key)} className={`inline-flex items-center gap-1 rounded-mio-sm hover:text-current cursor-pointer ${FOCUS} ${active ? (isDark ? 'text-white' : 'text-zinc-950') : ''}`}>
            {label} {active && <Arrow className="h-3 w-3" aria-hidden />}
          </button>
        ) : (
          label
        )}
      </th>
    );
  };
  return (
    <table className="w-full table-fixed border-separate border-spacing-0">
      {/* Los números con su ancho fijo (1.000.000 entra); la planilla usa lo que sobra. "Lo analizado"
          aparece solo cuando hay lugar (pisaba a "Guardado"); en una ventana muy angosta tampoco van
          "Guardado" ni la barra de calidad. */}
      <colgroup>
        <col />
        <col className="w-[112px]" />
        <col className="w-[64px] md:w-[128px]" />
        <col className="hidden w-[22%] xl:table-column" />
        <col className="hidden w-[104px] md:table-column" />
        <col className="w-[92px]" />
      </colgroup>
      <thead>
        <tr>
          {head('Planilla', 'nombre')}
          {head('Filas', 'filas', 'text-right')}
          {head('Calidad', 'calidad')}
          {head('Lo analizado', undefined, 'hidden text-left xl:table-cell')}
          {head('Guardado', 'recientes', 'hidden text-left md:table-cell')}
          <th scope="col"><span className="sr-only">Acciones</span></th>
        </tr>
      </thead>
      <tbody>
        {projects.map((p, i) => (
          <Row key={p.id} p={p} index={i} isDark={isDark} onOpen={() => onOpen(p)} onRemove={() => onRemove(p.id)} onRename={onRename && ((t) => onRename(p.id, t))} />
        ))}
      </tbody>
    </table>
  );
};
