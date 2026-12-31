import React, { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { ArrowLeft, Download } from 'lucide-react';
import type { User } from 'firebase/auth';
import { Adentro } from '@/pages/EscritorioPage';
import { Fondo } from '@/components/canvas/Fondo';
import { FaltaLaApp } from '@/components/ejemplo/FaltaLaApp';
import { instalar, sacar } from '@/components/ejemplo/ventana';
import type { Falta } from '@/components/ejemplo/grabado';
import { usePreferences } from '@/components/escritorio/usePreferences';
import { useTheme } from '@/components/escritorio/useTheme';
import { FOCUS, lilac, soft } from '@/components/escritorio/ui';
import { ir } from '@/lib/ir';

/** Quien mira el ejemplo no tiene cuenta: es lo que muestra la pantalla Cuenta. */
const VISITA = { uid: 'ejemplo', email: 'Cuenta de ejemplo', displayName: 'Ejemplo', metadata: {} } as User;

/**
 * El ejemplo de la web: la app de escritorio, con sus mismas pantallas, sobre unas planillas de muestra ya
 * analizadas por el motor de verdad (`grabado.ts`). Sin cuenta, sin servidor y sin subir nada. Lo que solo
 * puede hacer la app (abrir tu planilla, guardar, conectarse a una base, compartir) ofrece bajarla.
 */
export const EjemploPage: React.FC = () => {
  const [falta, setFalta] = useState<Falta | null>(null);
  // Antes de dibujar: las pantallas buscan la ventana de la app apenas aparecen.
  const [puesta] = useState(() => instalar(setFalta));
  useEffect(() => {
    instalar(setFalta);
    return sacar;
  }, []);
  return puesta ? <Pantalla falta={falta} onFalta={setFalta} /> : null;
};

const Pantalla: React.FC<{ falta: Falta | null; onFalta: (f: Falta | null) => void }> = ({ falta, onFalta }) => {
  const theme = useTheme();
  const prefs = usePreferences();
  const { isDark } = theme;
  const cerrar = useCallback(() => onFalta(null), [onFalta]);
  return (
    <MotionConfig reducedMotion={prefs.motion === 'reducido' ? 'always' : 'user'}>
      <Fondo kind={prefs.fondo} isDark={isDark} sober={prefs.palette === 'sobria' ? prefs.sobria : null} />
      {/* En un celular no entra el menú de la app: quedan las vistas del análisis. */}
      <div className="mio-app contents [&_#escritorio>nav]:hidden md:[&_#escritorio>nav]:flex">
        <aside aria-label="Sobre este ejemplo" data-no-print className="px-3 pt-3">
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-mio p-3 pl-4 ${lilac(isDark)}`}>
            <p className="min-w-[14rem] flex-1 text-[15px] leading-snug">
              <strong className="font-extrabold">Así se ve MIO.</strong> Las ventas son de muestra; los resultados los calculó la app.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => ir('/')} className={soft(isDark)}>
                <ArrowLeft className="h-4 w-4" aria-hidden /> Volver
              </button>
              <button type="button" onClick={() => ir('/descargar')} className={`inline-flex min-h-[44px] items-center gap-2 rounded-mio-sm bg-pal-violet px-5 text-sm font-bold text-white transition-colors duration-200 hover:bg-pal-violet-strong active:scale-[0.97] cursor-pointer ${FOCUS}`}>
                <Download className="h-4 w-4" aria-hidden /> Descargar MIO
              </button>
            </div>
          </div>
        </aside>
        <Adentro user={VISITA} theme={theme} prefs={prefs} onLeave={() => ir('/')} daysLeft={null} onShare={() => onFalta('compartir')} />
        {falta && <FaltaLaApp que={falta} isDark={isDark} onClose={cerrar} />}
      </div>
    </MotionConfig>
  );
};

export default EjemploPage;
