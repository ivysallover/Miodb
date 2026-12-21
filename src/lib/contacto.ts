import { EMAIL } from './solicitudes';

/**
 * Los mensajes de la página de contacto: cada uno se guarda en `mensajes_contacto` de Firestore. Se mandan
 * sin cuenta; las reglas (`dashboard-ia/firestore.rules`) solo dejan crear, con los campos y tamaños de acá,
 * y solo quien administra los lee (en `/admin`).
 */
export type NuevoMensaje = { nombre: string; email: string; empresa?: string; mensaje: string };
export type Mensaje = Required<NuevoMensaje> & { id: string; creado: Date | null };

/** Topes de largo (los mismos que en las reglas). */
export const TOPES = { nombre: 200, email: 254, empresa: 200, mensaje: 4000 } as const;

/** Qué falta o está mal, en palabras para quien escribe, o `null` si se puede mandar. */
export function problemaMensaje(m: NuevoMensaje): string | null {
  if (!m.nombre.trim()) return 'Falta tu nombre.';
  if (!EMAIL.test(m.email.trim())) return 'Revisá el mail: no parece una dirección válida.';
  if (!m.mensaje.trim()) return 'Falta el mensaje.';
  return null;
}

/** Lo que se guarda, recortado y limpio (sin la hora, que la pone el servidor). */
export const mensajeLimpio = (m: NuevoMensaje) => ({
  nombre: m.nombre.trim().slice(0, TOPES.nombre),
  email: m.email.trim().slice(0, TOPES.email),
  empresa: (m.empresa ?? '').trim().slice(0, TOPES.empresa),
  mensaje: m.mensaje.trim().slice(0, TOPES.mensaje),
});

/** Guarda el mensaje. Si falla, tira el error: la página no dice que llegó si no llegó. */
export async function enviarMensaje(m: NuevoMensaje): Promise<void> {
  const p = problemaMensaje(m);
  if (p) throw new Error(p);
  const [{ addDoc, collection, serverTimestamp }, { db }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  await addDoc(collection(db, 'mensajes_contacto'), { ...mensajeLimpio(m), creado: serverTimestamp() });
}

/** Los mensajes, del más nuevo al más viejo (solo para quien administra). */
export async function listarMensajes(max = 200): Promise<Mensaje[]> {
  const [{ collection, getDocs, limit, orderBy, query, Timestamp }, { db }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  const snap = await getDocs(query(collection(db, 'mensajes_contacto'), orderBy('creado', 'desc'), limit(max)));
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      nombre: String(x.nombre ?? ''),
      email: String(x.email ?? ''),
      empresa: String(x.empresa ?? ''),
      mensaje: String(x.mensaje ?? ''),
      creado: x.creado instanceof Timestamp ? x.creado.toDate() : null,
    };
  });
}
