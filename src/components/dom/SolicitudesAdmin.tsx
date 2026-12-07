import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { listarSolicitudes, type Solicitud } from '@/lib/solicitudes';

/**
 * Pestaña de `/admin` con las solicitudes de arrepentimiento y baja que llegaron (`solicitudes_consumidor`).
 * Solo quien administra las puede leer (reglas de Firestore). Responder es a mano, por mail, con el código.
 */
export const SolicitudesAdmin: React.FC<{ onCount?: (n: number) => void }> = ({ onCount }) => {
  const [items, setItems] = useState<Solicitud[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listarSolicitudes();
      setItems(list);
      onCount?.(list.length);
    } catch (err) {
      console.warn('[admin] no se pudieron leer las solicitudes', err);
      setError('No se pudieron leer las solicitudes. ¿Entraste con una cuenta de administración y están publicadas las reglas de Firestore?');
    } finally {
      setLoading(false);
    }
  }, [onCount]);

  useEffect(() => {
    load();
  }, [load]);

  const mailto = (s: Solicitud) => {
    const que = s.tipo === 'baja' ? 'baja' : 'arrepentimiento';
    const subject = `MIO: recibimos tu solicitud de ${que} (${s.codigo})`;
    const body = `Hola ${s.nombre}:\n\nRecibimos tu solicitud de ${que}. Código de trámite: ${s.codigo}.\n\n`;
    return `mailto:${encodeURIComponent(s.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="rounded-mio bg-white dark:bg-[#0e0c19] p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold font-sans text-zinc-950 dark:text-white">Arrepentimiento y bajas</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Cada una se confirma por mail con su código dentro de las 24 horas.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="h-10 px-4 rounded-mio-sm bg-black/[0.05] dark:bg-white/10 text-xs font-mono font-bold flex items-center gap-2 cursor-pointer disabled:cursor-wait"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {items && items.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">Todavía no llegó ninguna.</p>}

      {items && items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((s) => (
            <li key={s.codigo} className="rounded-mio-sm bg-black/[0.03] dark:bg-white/[0.05] p-4 text-sm space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#7647eb] dark:text-[#bdf559]">{s.codigo}</span>
                <span className="text-xs text-zinc-500">{s.creado ? s.creado.toLocaleString('es-AR') : 'sin hora'}</span>
              </div>
              <div className="text-zinc-950 dark:text-white">
                <strong>{s.tipo === 'baja' ? 'Baja' : 'Arrepentimiento'}</strong> · {s.nombre} ·{' '}
                <a href={mailto(s)} className="underline">{s.email}</a>
                {s.origen === 'cuenta' && <span className="text-zinc-500"> · desde su cuenta</span>}
              </div>
              {(s.transaccionId || s.fechaContratacion) && (
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {s.transaccionId && <>Transacción: {s.transaccionId}</>}
                  {s.transaccionId && s.fechaContratacion && ' · '}
                  {s.fechaContratacion && <>Contratado: {s.fechaContratacion}</>}
                </div>
              )}
              {s.motivo && <p className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap">{s.motivo}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default SolicitudesAdmin;
