import React from 'react';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { useMioStore } from '@/utils/useMioStore';
import { ir } from '@/lib/ir';
import { FOCUS, slab, tool } from '@/components/escritorio/ui';

const ENLACES = [
  { path: '/ejemplo', label: 'Ejemplo' },
  { path: '/descargar', label: 'Descargar' },
  { path: '/contacto', label: 'Contacto' },
];

/** El marco de las páginas del sitio que no son la portada (descargar, contacto, administración): la barra y el contenido. */
export const SitioShell: React.FC<{ actual?: string; children: React.ReactNode }> = ({ actual, children }) => {
  const isDark = useMioStore((s) => s.theme) === 'dark';
  const setTheme = useMioStore((s) => s.setTheme);
  return (
    <div className="mio-app mx-auto w-full max-w-[1440px] space-y-2.5 p-3 sm:space-y-3">
      <nav aria-label="Sitio" className={`flex items-center gap-0.5 rounded-mio p-1.5 sm:gap-1.5 ${slab(isDark)}`}>
        <button type="button" onClick={() => ir('/')} aria-label="Volver al inicio" className={`${tool(isDark)} mr-auto max-sm:!px-2`}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> <span className="font-climate font-normal tracking-[0.06em]">MIO</span>
        </button>
        {ENLACES.map((e) => (
          <button key={e.path} type="button" onClick={() => ir(e.path)} aria-current={actual === e.path ? 'page' : undefined} className={`${tool(isDark, actual === e.path)} max-sm:!px-2 max-sm:!text-sm`}>
            {e.label}
          </button>
        ))}
        <button type="button" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Pasar a tema claro' : 'Pasar a tema oscuro'} className={`${tool(isDark)} max-sm:!px-2 ${FOCUS}`}>
          {isDark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
        </button>
      </nav>
      <main className="space-y-2.5 sm:space-y-3">{children}</main>
    </div>
  );
};
