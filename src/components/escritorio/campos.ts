import type { Connection, Field } from './desktop';

/** Los campos que están mal y por qué (`''`: marcado, con el motivo en otro). */
export type Mal = Record<string, string>;
/** Marca varios campos por un mismo motivo, que se lee en el primero. */
export const marcar = (campos: string[], motivo: string): Mal => Object.fromEntries(campos.map((c, i) => [c, i ? '' : motivo]));

/** Lo que falta o no puede ser en una conexión, antes de probarla. */
export const revisarConexion = (c: Connection): Mal => ({
  ...(!c.servidor.trim() && { servidor: 'Falta el servidor.' }),
  ...((c.puerto ?? 1) > 65535 && { puerto: 'El puerto va de 1 a 65535.' }),
  ...(!c.base.trim() && { base: 'Falta el nombre de la base.' }),
  ...(!c.usuario.trim() && { usuario: 'Falta el usuario.' }),
});

/** A qué campos apunta cada error de conexión (los textos son de `engine/src/database.rs`). */
const CULPABLES: [RegExp, string[]][] = [
  [/^El usuario o la contraseña no coinciden/, ['usuario', 'contrasena']],
  [/^Esa base no existe en el servidor/, ['base']],
  [/revisá el servidor y el puerto/, ['servidor', 'puerto']],
];
/** Los campos que marca un error de conexión; vacío si no es de ninguno. */
export const malDeConexion = (error: string): Mal => marcar(CULPABLES.find(([r]) => r.test(error))?.[1] ?? [], error);

/** Por qué no se puede mandar una consulta (las mismas reglas que `own_query`), o `null` si está bien. */
export const revisarConsulta = (q: string): string | null => {
  const own = q.trim().replace(/;+$/, '').trim();
  if (!own) return 'Escribí la consulta.';
  // Los comentarios del principio no cuentan para ver con qué empieza.
  if (!/^(select|with)\b/i.test(own.replace(/^(\s|--.*(\n|$)|\/\*[\s\S]*?\*\/)+/, ''))) return 'La consulta tiene que empezar con SELECT (o WITH): MIO solo lee.';
  return own.includes(';') ? 'Escribí una sola consulta, sin ";" en el medio.' : null;
};

/** "01/02/2025" de "2025-02-01". */
export const day = (iso: string) => iso.split('-').reverse().join('/');

/** Un rango de fechas que no puede dar ninguna fila: al revés, o todo afuera de lo que tiene la planilla. */
export const revisarFechas = ({ desde, hasta }: { desde?: string; hasta?: string }, f: Field): Mal => {
  if (desde && hasta && desde > hasta) return marcar(['hasta', 'desde'], '"Hasta" tiene que ser igual o posterior a "Desde".');
  if (desde && f.hasta && desde > f.hasta) return marcar(['desde'], `La planilla termina el ${day(f.hasta)}.`);
  if (hasta && f.desde && hasta < f.desde) return marcar(['hasta'], `La planilla empieza el ${day(f.desde)}.`);
  return {};
};
