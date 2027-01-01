import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { malDeConexion, revisarConexion, revisarConsulta, revisarFechas } from '@/components/escritorio/campos';
import type { Connection, Field } from '@/components/escritorio/desktop';

const motor = readFileSync('desktop/engine/src/database.rs', 'utf8').replace(/«|»/g, '"');
const conexion: Connection = { motor: 'postgres', servidor: 'localhost', base: 'ventas', usuario: 'mio' };

describe('los campos mal', () => {
  it('una conexión dice qué le falta, campo por campo', () => {
    expect(revisarConexion(conexion)).toEqual({});
    expect(Object.keys(revisarConexion({ ...conexion, servidor: ' ', usuario: '' }))).toEqual(['servidor', 'usuario']);
    expect(revisarConexion({ ...conexion, puerto: 70000 })).toEqual({ puerto: 'El puerto va de 1 a 65535.' });
  });

  it('los errores del motor caen en su campo, con los textos que el motor usa hoy', () => {
    const errores: [string, string[]][] = [
      ['El usuario o la contraseña no coinciden.', ['usuario', 'contrasena']],
      ['Esa base no existe en el servidor: revisá el nombre.', ['base']],
      ['No pude llegar al servidor: revisá el servidor y el puerto, y que tu compu pueda llegar a él (red, VPN, firewall).', ['servidor', 'puerto']],
    ];
    for (const [texto, campos] of errores) {
      expect(motor).toContain(texto);
      expect(Object.keys(malDeConexion(texto))).toEqual(campos);
      expect(malDeConexion(texto)[campos[0]]).toBe(texto);
    }
    expect(malDeConexion('El usuario no tiene permiso para leer eso.')).toEqual({});
  });

  it('una consulta se frena por lo mismo que la frenaría el motor', () => {
    for (const bien of ['SELECT 1', ' select * from ventas; ', '-- mis ventas\nWITH x AS (SELECT 1) SELECT * FROM x', '/* a */ -- b\nSELECT 1']) expect(revisarConsulta(bien)).toBeNull();
    for (const mal of ['DELETE FROM ventas', 'SELECT 1; SELECT 2', '-- SELECT 1']) expect(motor).toContain(revisarConsulta(mal));
    expect(revisarConsulta('  ')).toBe('Escribí la consulta.');
  });

  it('un rango de fechas al revés o afuera de la planilla no se analiza', () => {
    const f = { nombre: 'fecha', desde: '2025-01-01', hasta: '2025-12-31' } as Field;
    expect(revisarFechas({ desde: '2025-03-01', hasta: '2025-03-01' }, f)).toEqual({});
    expect(revisarFechas({}, f)).toEqual({});
    expect(revisarFechas({ desde: '2025-05-01', hasta: '2025-03-01' }, f).hasta).toBeTruthy();
    expect(revisarFechas({ desde: '2026-02-01' }, f)).toEqual({ desde: 'La planilla termina el 31/12/2025.' });
    expect(revisarFechas({ hasta: '2024-02-01' }, f)).toEqual({ hasta: 'La planilla empieza el 01/01/2025.' });
  });
});
