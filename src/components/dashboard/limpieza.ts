import { comillas } from '@panel/components/charts/plainText';
/**
 * Lo que hizo la limpieza, en palabras de negocio. Los motores (Python y Rust) escriben cada paso en
 * términos técnicos ("nulos imputados con la mediana", "downcasting") y tienen que seguir dando el mismo
 * texto entre sí; acá se traduce para mostrarlo. Lo que no le importa a quien lee (cómo se guardan los
 * números en memoria) no se muestra; un paso que no se reconoce queda tal cual.
 */

const n = (s: string) => Number(s).toLocaleString('es-AR', { maximumFractionDigits: 2 });

const RULES: [RegExp, (...m: string[]) => string | null][] = [
  [/^Locale detectado: [^ ]+ \(decimal: '(.)', miles: '(.)', dayfirst: (\w+)\)\.$/, (dec, thousands, dayfirst) =>
    `En general leí los números con ${dec === ',' ? 'coma' : 'punto'} para los decimales${thousands.trim() ? ` y ${thousands === '.' ? 'punto' : 'coma'} para los miles` : ''}${dayfirst === 'True' ? ', y las fechas como día/mes/año' : ''}; cada valor distinto se leyó con su propio formato.`],
  [/^Columna '(.+)': convertida de moneda\/porcentaje a float64/, (col) => `En «${col}» saqué el signo $ (o %) y los puntos de miles, para poder sumarla.`],
  [/^Columna '(.+)': convertida exitosamente a numérico \(([\d.]+)% de valores parseables\)\.$/, (col, pct) =>
    `«${col}» tenía números escritos como texto: los pasé a número${Number(pct) < 100 ? ` (se pudo con el ${n(pct)} %)` : ''}.`],
  [/^Columna '(.+)': parseada como fecha con dayfirst=(\w+)(?: \((\d+) fechas potencialmente ambiguas.*\))?\.$/, (col, dayfirst, amb) =>
    `«${col}» se leyó como fecha${dayfirst === 'True' ? ' (día/mes/año)' : ''}${amb ? `; ${n(amb)} podían leerse de dos maneras y tomé el día primero` : ''}.`],
  [/^Columna '(.+)': (\d+) nulos imputados con la mediana \((.+)\)\.$/, (col, k, med) =>
    `«${col}» tenía ${n(k)} ${k === '1' ? 'celda vacía' : 'celdas vacías'}: ${k === '1' ? 'la completé' : 'las completé'} con el valor del medio (${n(med)}).`],
  [/^Columna '(.+)': (\d+) nulos imputados con la moda \('(.*)'\)\.$/, (col, k, mode) =>
    `«${col}» tenía ${n(k)} ${k === '1' ? 'celda vacía' : 'celdas vacías'}: ${k === '1' ? 'la completé' : 'las completé'} con el valor más común («${mode}»).`],
  [/^Columna '(.+)': (\d+) celdas vacías quedaron vacías\.$/, (col, k) =>
    `«${col}» tiene ${n(k)} ${k === '1' ? 'celda vacía' : 'celdas vacías'}: ${k === '1' ? 'la dejé' : 'las dejé'} así, sin inventar un valor.`],
  [/^Columna '(.+)': (\d+) celdas vacías quedaron como «(.+)»\.$/, (col, k, label) =>
    `«${col}» tiene ${n(k)} ${k === '1' ? 'celda vacía' : 'celdas vacías'}: ${k === '1' ? 'aparece' : 'aparecen'} como «${label}», así en los grupos se ve cuánto no tiene dato.`],
  [/^Columna '(.+)': (\d+) celdas vacías pasaron a 0: /, (col, k) =>
    `«${col}» tenía ${n(k)} ${k === '1' ? 'celda vacía' : 'celdas vacías'}: ${k === '1' ? 'la puse' : 'las puse'} en 0, porque la columna nunca tiene un 0 escrito y vacío quiere decir sin descuento.`],
  [/^Columna '(.+)': (\d+) fechas vacías tomaron el día de las filas de al lado/, (col, k) =>
    `«${col}» tenía ${n(k)} ${k === '1' ? 'fecha vacía' : 'fechas vacías'} entre filas del mismo día: ${k === '1' ? 'le puse' : 'les puse'} ese día.`],
  [/^Columna '(.+)': (\d+) fechas vacías quedaron vacías\.$/, (col, k) =>
    `«${col}» tiene ${n(k)} ${k === '1' ? 'fecha vacía' : 'fechas vacías'}: ${k === '1' ? 'la dejé' : 'las dejé'} así, porque no hay cómo saber qué día ${k === '1' ? 'era' : 'eran'}.`],
  [/^Columna '(.+)': (\d+) fechas nulas imputadas mediante forward-fill/, (col, k) => `«${col}» tenía ${n(k)} fechas vacías: les puse la de la fila anterior.`],
  [/^Columna '(.+)': (\d+) fechas nulas preservadas/, (col, k) => `«${col}» tiene ${n(k)} fechas vacías: las dejé así, porque las filas no están en orden de fecha.`],
  [/^Columna '(.+)': (\d+) fechas muy lejos del resto \((.+)\) quedaron vacías\.$/, (col, k, years) =>
    `«${col}» tenía ${n(k)} ${k === '1' ? 'fecha' : 'fechas'} muy lejos del resto (${years}): las dejé vacías para que no arruinen lo que pasa en el tiempo.`],
  [/^Columna '(.+)': (\d+) formas de escribir (\d+) valor(?:es)? se unificaron\.$/, (col, many, groups) =>
    `En «${col}» unifiqué ${n(many)} formas de escribir ${groups === '1' ? 'un mismo valor' : `${n(groups)} valores`} (mayúsculas, acentos, espacios).`],
  [/^Columna '(.+)': (\d+) vacías (.+), que acierta el ([\d.]+) % de las veces\.$/, (col, k, how, hits) =>
    `«${col}» tenía ${n(k)} celdas vacías: ${how} (acierta el ${n(hits)} %).`],
  [/^Se sacaron (\d+) filas de totales o subtotales \((.*)\): sumarlas contaría todo dos veces\.$/, (k, which) =>
    `Saqué ${n(k)} ${k === '1' ? 'fila' : 'filas'} de totales o subtotales (${which.replace(/'/g, '«').replace(/«(?=[,)]|$)/g, '»')}): sumarlas contaría todo dos veces.`],
  [/^Columna '(.+)': (\d+) fechas venían como número de Excel/, (col, k) => `«${col}» traía ${n(k)} fechas como número de Excel: las leí como fechas.`],
  [/^Columna '(.+)': venía con la unidad «(.+)» pegada; quedó el número\.$/, (col, unit) => `«${col}» traía la unidad «${unit}» pegada a cada número: quedó solo el número.`],
  [/^Columna '(.+)': las celdas con «(.+)» quedaron como Sí y las vacías como No\.$/, (col, mark) => `«${col}» era para tildar: las celdas con «${mark}» son Sí y las vacías, No.`],
  [/^Columna '(.+)': (\d+) valores infinitos o demasiado grandes quedaron vacíos\.$/, (col, k) => `«${col}» tenía ${n(k)} ${k === '1' ? 'valor infinito o demasiado grande' : 'valores infinitos o demasiado grandes'}: los dejé vacíos.`],
  [/^Se eliminaron (\d+) filas duplicadas exactas\.$/, (k) => `Saqué ${n(k)} ${k === '1' ? 'fila repetida' : 'filas repetidas'} (iguales en todo).`],
  [/^Se conservaron (\d+) filas duplicadas exactas: su número está vacío/, (k) =>
    `${k === '1' ? 'Una fila es igual' : `${n(k)} filas son iguales`} a otra en todo: ${k === '1' ? 'la dejé' : 'las dejé'}, porque su número está vacío o se repite en ventas distintas y pueden ser ventas iguales.`],
  [/^Se conservaron (\d+) filas duplicadas exactas/, (k) =>
    `${k === '1' ? 'Una fila es igual' : `${n(k)} filas son iguales`} a otra en todo: ${k === '1' ? 'la dejé' : 'las dejé'}, porque ninguna columna identifica cada fila y pueden ser ventas iguales.`],
  [/^Se eliminaron (\d+) filas completamente vacías\.$/, (k) => `Saqué ${n(k)} ${k === '1' ? 'fila vacía' : 'filas vacías'}.`],
  [/^Se eliminaron (\d+) columna\(s\) completamente vacías: \[(.*)\]\.$/, (k, list) => `Saqué ${k === '1' ? 'una columna vacía' : `${n(k)} columnas vacías`}: ${list}.`],
  [/^Se convirtieron (\d+) celdas con valores/, (k) => `${n(k)} celdas decían «N/A», «-» o «s/d»: las tomé como vacías.`],
  [/^Se normalizaron encabezados/, () => 'Arreglé nombres de columnas que tenían espacios de más o saltos de línea.'],
  [/^Se optimizó memoria/, () => null],
];

/** Cada paso de la limpieza, en palabras de negocio (sin los que no le dicen nada a quien lee). */
export function plainCleaning(actions: string[]): string[] {
  return actions.flatMap((a) => {
    for (const [re, say] of RULES) {
      const m = a.match(re);
      if (m) {
        const text = say(...m.slice(1));
        return text ? [text] : [];
      }
    }
    return [a];
  }).map(comillas);
}
