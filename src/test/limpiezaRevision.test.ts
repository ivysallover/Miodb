import { describe, expect, it } from 'vitest';
import { difference, effect } from '@/components/escritorio/Limpieza';
import type { CleaningFix, CleaningReview } from '@/components/escritorio/desktop';

const fix = (f: Partial<CleaningFix>): CleaningFix => ({ id: 'totales', tipo: 'totales', columna: null, cuantas: 1, hecho: true, texto: '', ejemplos: [], al_reves: null, ...f });
const review = (archivo: CleaningReview['archivo'], ahora: CleaningReview['ahora']): CleaningReview => ({ columna: 'total', columnas: ['total'], archivo, ahora, arreglos: [], otros: [], cambios: [] });

describe('Revisá la limpieza: lo que se dice del total', () => {
  it('compara lo que suma MIO con el archivo tal cual', () => {
    expect(difference(review({ filas: 11, total: 26400 }, { filas: 9, total: 11700 }))).toBe('MIO suma 14.700 menos que el archivo tal cual, con 2 filas menos.');
    expect(difference(review({ filas: 5, total: 100 }, { filas: 5, total: 150.5 }))).toBe('MIO suma 50,50 más que el archivo tal cual.');
    expect(difference(review({ filas: 5, total: 100 }, { filas: 5, total: 100 }))).toBe('MIO suma lo mismo que el archivo.');
    expect(difference(review({ filas: 5, total: null }, { filas: 4, total: null }))).toBe('Quedan 4 filas de las 5 del archivo.');
  });

  it('dice cuánto movería el total cada arreglo, según cómo está', () => {
    expect(effect(fix({ al_reves: { filas: 10, total: 13200 } }), 11700)).toBe('Si lo deshacés, el total sube 1.500 (queda en 13.200).');
    expect(effect(fix({ hecho: false, al_reves: { filas: 9, total: 11700 } }), 13200)).toBe('Si lo volvés a hacer, el total baja 1.500 (queda en 11.700).');
    expect(effect(fix({ tipo: 'iguales', hecho: false, al_reves: { filas: 8, total: 10200 } }), 11700)).toBe('Si las sacás, el total baja 1.500 (queda en 10.200).');
    expect(effect(fix({ al_reves: { filas: 9, total: 11700 } }), 11700)).toBe('Si lo deshacés, el total no cambia.');
    expect(effect(fix({}), 11700)).toBeNull();
  });
});
