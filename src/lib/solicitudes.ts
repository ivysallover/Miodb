/**
 * Solicitudes de arrepentimiento (Res. 424/2020) y de baja (Res. 271/2020): cada una se guarda en
 * `solicitudes_consumidor/{codigo}` de Firestore para que le llegue a MIO. Se pueden mandar sin cuenta
 * (la ley no permite pedir registro previo); las reglas (`dashboard-ia/firestore.rules`) solo dejan crear,
 * con los campos y tamaños de acá, y solo quien administra las lee (en `/admin`, pestaña Solicitudes).
 *
 * Firestore entra recién al mandar o al listar (import dinámico): este archivo lo usa también el modal de
 * la barra, que está en la primera carga.
 */

export type TipoSolicitud = 'arrepentimiento' | 'baja';
export type OrigenSolicitud = 'pagina' | 'cuenta';

export type NuevaSolicitud = {
  tipo: TipoSolicitud;
  nombre: string;
  email: string;
  transaccionId?: string;
  /** Fecha de contratación, AAAA-MM-DD (o vacía). */
  fechaContratacion?: string;
  motivo?: string;
  origen: OrigenSolicitud;
  /** La cuenta que la manda, si hay alguien ingresado. */
  uid?: string | null;
};

export type Solicitud = Required<Omit<NuevaSolicitud, 'uid'>> & { codigo: string; uid: string | null; creado: Date | null };

/** Topes de largo (los mismos que en las reglas). */
export const MAX = { nombre: 200, email: 254, transaccionId: 120, motivo: 2000 } as const;

// Sin 0/O ni 1/I/L, para que se pueda dictar sin errores.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Código de trámite: `ARR-2026-XXXXXXXX` o `BAJA-2026-XXXXXXXX`, con 8 letras al azar (~40 bits). */
export function nuevoCodigo(tipo: TipoSolicitud, ahora = new Date()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const cola = Array.from(bytes, (b) => LETRAS[b % LETRAS.length]).join('');
  return `${tipo === 'baja' ? 'BAJA' : 'ARR'}-${ahora.getFullYear()}-${cola}`;
}

export const CODIGO = /^(ARR|BAJA)-[0-9]{4}-[A-Z0-9]{8}$/;
export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const FECHA = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** Lo que se guarda, ya recortado y limpio (sin la hora, que la pone el servidor). */
export function payload(s: NuevaSolicitud, codigo: string) {
  const fecha = (s.fechaContratacion ?? '').trim();
  return {
    codigo,
    tipo: s.tipo,
    nombre: s.nombre.trim().slice(0, MAX.nombre),
    email: s.email.trim().slice(0, MAX.email),
    transaccionId: (s.transaccionId ?? '').trim().slice(0, MAX.transaccionId),
    fechaContratacion: FECHA.test(fecha) ? fecha : '',
    motivo: (s.motivo ?? '').trim().slice(0, MAX.motivo),
    origen: s.origen,
    uid: s.uid ?? null,
  };
}

/** Problema con lo cargado, en palabras para quien la manda, o `null` si está bien. */
export function problema(s: NuevaSolicitud): string | null {
  if (!s.nombre.trim()) return 'Falta el nombre.';
  if (!EMAIL.test(s.email.trim())) return 'Revisá el mail: no parece una dirección válida.';
  return null;
}

/** Guarda la solicitud y devuelve su código. Si falla, tira el error: la página no da por hecho el trámite. */
export async function enviarSolicitud(s: NuevaSolicitud): Promise<string> {
  const p = problema(s);
  if (p) throw new Error(p);
  const [{ doc, setDoc, serverTimestamp }, { db }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  const codigo = nuevoCodigo(s.tipo);
  await setDoc(doc(db, 'solicitudes_consumidor', codigo), { ...payload(s, codigo), creado: serverTimestamp() });
  return codigo;
}

/** Las solicitudes, de la más nueva a la más vieja (solo para quien administra). */
export async function listarSolicitudes(max = 200): Promise<Solicitud[]> {
  const [{ collection, getDocs, limit, orderBy, query, Timestamp }, { db }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  const snap = await getDocs(query(collection(db, 'solicitudes_consumidor'), orderBy('creado', 'desc'), limit(max)));
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      codigo: d.id,
      tipo: x.tipo === 'baja' ? 'baja' : 'arrepentimiento',
      nombre: String(x.nombre ?? ''),
      email: String(x.email ?? ''),
      transaccionId: String(x.transaccionId ?? ''),
      fechaContratacion: String(x.fechaContratacion ?? ''),
      motivo: String(x.motivo ?? ''),
      origen: x.origen === 'cuenta' ? 'cuenta' : 'pagina',
      uid: typeof x.uid === 'string' ? x.uid : null,
      creado: x.creado instanceof Timestamp ? x.creado.toDate() : null,
    };
  });
}
