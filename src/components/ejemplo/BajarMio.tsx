import React from 'react';
import { Download } from 'lucide-react';
import { DESCARGAS, useMiPlataforma, type Plataforma } from '@/lib/descargas';
import { PRIMARY, soft } from '@/components/escritorio/ui';

/** El instalador de la compu de quien mira y, al lado, el de la otra; en un celular, que se baja desde una compu. */
export const BajarMio: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const mine = useMiPlataforma();
  if (mine === undefined) return <div className="min-h-[52px]" />;
  const todas = Object.keys(DESCARGAS) as Plataforma[];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        {mine && (
          <a href={DESCARGAS[mine].url} className={PRIMARY}>
            <Download className="h-5 w-5" aria-hidden /> Descargar para {mine === 'windows' ? 'Windows' : 'Mac'}
          </a>
        )}
        {todas.filter((p) => p !== mine).map((p) => (
          <a key={p} href={DESCARGAS[p].url} className={`${soft(isDark)} min-h-[52px] px-6 text-base`}>
            {DESCARGAS[p].label}
          </a>
        ))}
      </div>
      {mine === null && <p className="mt-4 text-[15px] font-bold">MIO se instala en una compu: abrí esta página desde ahí.</p>}
    </>
  );
};
