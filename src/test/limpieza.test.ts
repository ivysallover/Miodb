import { describe, expect, it } from 'vitest';
import { plainCleaning } from '@/components/dashboard/limpieza';

describe('la limpieza en palabras de negocio', () => {
  it('cuenta las fechas descartadas y lo que unificó', () => {
    expect(plainCleaning(["Columna 'fecha': 1074 fechas muy lejos del resto (2027) quedaron vacías.", "Columna 'medio': 18 formas de escribir 6 valores se unificaron."])).toEqual([
      '«fecha» tenía 1.074 fechas muy lejos del resto (2027): las dejé vacías para que no arruinen lo que pasa en el tiempo.',
      'En «medio» unifiqué 18 formas de escribir 6 valores (mayúsculas, acentos, espacios).',
    ]);
  });

  it('traduce lo que escriben los motores y saca lo que no le importa a quien lee', () => {
    // Lo que devolvió el motor con el ejemplo de la app.
    const actions = [
      "Locale detectado: es-AR (decimal: ',', miles: '.', dayfirst: True).",
      "Columna 'monto': convertida de moneda/porcentaje a float64 usando separador decimal ','.",
      "Columna 'fecha': parseada como fecha con dayfirst=True (30 fechas potencialmente ambiguas tratadas con dayfirst=True).",
      "Columna 'unidades': 8 nulos imputados con la mediana (9.0).",
      "Columna 'segmento': 1 nulos imputados con la moda ('Mayorista').",
      'Se eliminaron 12 filas duplicadas exactas.',
      'Se optimizó memoria mediante downcasting selectivo en 2 columnas continuas no-sensibles (columnas monetarias e IDs blindadas en float64).',
      'Un paso nuevo que todavía no tiene traducción.',
    ];
    expect(plainCleaning(actions)).toEqual([
      'En general leí los números con coma para los decimales y punto para los miles, y las fechas como día/mes/año; cada valor distinto se leyó con su propio formato.',
      'En «monto» saqué el signo $ (o %) y los puntos de miles, para poder sumarla.',
      '«fecha» se leyó como fecha (día/mes/año); 30 podían leerse de dos maneras y tomé el día primero.',
      '«unidades» tenía 8 celdas vacías: las completé con el valor del medio (9).',
      '«segmento» tenía 1 celda vacía: la completé con el valor más común («Mayorista»).',
      'Saqué 12 filas repetidas (iguales en todo).',
      'Un paso nuevo que todavía no tiene traducción.',
    ]);
  });

  it('dice que los vacíos y las filas repetidas sin número de ticket quedaron como estaban', () => {
    expect(plainCleaning([
      "Columna 'total': 200 celdas vacías quedaron vacías.",
      'Se conservaron 311 filas duplicadas exactas: ninguna columna identifica cada fila.',
      'Se conservaron 24 filas duplicadas exactas: su número está vacío o se repite en ventas distintas.',
    ])).toEqual([
      '«total» tiene 200 celdas vacías: las dejé así, sin inventar un valor.',
      '311 filas son iguales a otra en todo: las dejé, porque ninguna columna identifica cada fila y pueden ser ventas iguales.',
      '24 filas son iguales a otra en todo: las dejé, porque su número está vacío o se repite en ventas distintas y pueden ser ventas iguales.',
    ]);
  });

  it('dice qué vacíos completó y por qué', () => {
    expect(plainCleaning([
      "Columna 'zona': 12 celdas vacías quedaron como «Sin dato».",
      "Columna 'descuento': 300 celdas vacías pasaron a 0: la columna no tiene ningún 0 escrito, así que vacío quiere decir sin descuento.",
      "Columna 'fecha': 1 fechas vacías tomaron el día de las filas de al lado, que es el mismo.",
      "Columna 'fecha': 2 fechas vacías quedaron vacías.",
    ])).toEqual([
      '«zona» tiene 12 celdas vacías: aparecen como «Sin dato», así en los grupos se ve cuánto no tiene dato.',
      '«descuento» tenía 300 celdas vacías: las puse en 0, porque la columna nunca tiene un 0 escrito y vacío quiere decir sin descuento.',
      '«fecha» tenía 1 fecha vacía entre filas del mismo día: le puse ese día.',
      '«fecha» tiene 2 fechas vacías: las dejé así, porque no hay cómo saber qué día eran.',
    ]);
  });
});
