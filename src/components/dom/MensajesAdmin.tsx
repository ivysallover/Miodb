import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { listarMensajes, type Mensaje } from '@/lib/contacto';

/** Lo que llegó por la página de contacto (`mensajes_contacto`): solo lo lee quien administra. Se contesta a mano, por mail. */
export const MensajesAdmin: React.FC = () => {
  const [items, setItems] = useState<Mensaje[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await listarMensajes());
    } catch (err) {
      console.warn('[admin] no se pudieron leer los mensajes', err);
      setError('No se pudieron leer los mensajes. ¿Están publicadas las reglas de Firestore?');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const mailto = (m: Mensaje) => `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Tu mensaje a MIO')}&body=${encodeURIComponent(`Hola ${m.nombre}:\n\n`)}`;

  return (
    <div className="space-y-4 rounded-mio bg-white p-6 dark:bg-[#0e0c19]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-sans text-base font-extrabold text-zinc-950 dark:text-white">Mensajes de contacto{items ? ` (${items.length})` : ''}</h2>
        <button type="button" onClick={load} disabled={loading} className="flex h-10 cursor-pointer items-center gap-2 rounded-mio-sm bg-black/[0.05] px-4 text-xs font-bold disabled:cursor-wait dark:bg-white/10">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden /> Actualizar
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {items?.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">Todavía no llegó ninguno.</p>}
      {!!items?.length && (
        <ul className="space-y-1.5">
          {items.map((m) => (
            <li key={m.id} className="space-y-1 rounded-mio-sm bg-black/[0.03] p-4 text-sm dark:bg-white/[0.05]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-zinc-950 dark:text-white">
                <span><strong>{m.nombre}</strong>{m.empresa && ` · ${m.empresa}`} · <a href={mailto(m)} className="underline">{m.email}</a></span>
                <span className="text-xs text-zinc-500">{m.creado ? m.creado.toLocaleString('es-AR') : 'sin hora'}</span>
              </div>
              <p className="whitespace-pre-wrap text-zinc-700 [overflow-wrap:anywhere] dark:text-zinc-300">{m.mensaje}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
