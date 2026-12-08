import { describe, expect, it } from 'vitest';
import { CODIGO, nuevoCodigo, payload, problema, type NuevaSolicitud } from '@/lib/solicitudes';

const base: NuevaSolicitud = { tipo: 'arrepentimiento', nombre: ' Ana Pérez ', email: 'ana@correo.com', origen: 'pagina' };

describe('solicitudes de arrepentimiento y baja', () => {
  it('arma códigos que aceptan las reglas, con el prefijo del trámite', () => {
    const fecha = new Date(2026, 11, 7);
    for (let i = 0; i < 200; i++) {
      const arr = nuevoCodigo('arrepentimiento', fecha);
      const baja = nuevoCodigo('baja', fecha);
      expect(arr).toMatch(CODIGO);
      expect(baja).toMatch(CODIGO);
      expect(arr.startsWith('ARR-2026-')).toBe(true);
      expect(baja.startsWith('BAJA-2026-')).toBe(true);
    }
  });

  it('no repite códigos', () => {
    const vistos = new Set(Array.from({ length: 2000 }, () => nuevoCodigo('baja')));
    expect(vistos.size).toBe(2000);
  });

  it('guarda solo los campos que permiten las reglas, recortados', () => {
    const p = payload({ ...base, motivo: 'x'.repeat(5000), fechaContratacion: '07/12/2026' }, 'ARR-2026-ABCDEFGH');
    expect(Object.keys(p).sort()).toEqual(['codigo', 'email', 'fechaContratacion', 'motivo', 'nombre', 'origen', 'tipo', 'transaccionId', 'uid']);
    expect(p.nombre).toBe('Ana Pérez');
    expect(p.motivo).toHaveLength(2000);
    expect(p.fechaContratacion).toBe('');
    expect(p.uid).toBeNull();
    expect(payload({ ...base, fechaContratacion: '2026-12-01' }, 'ARR-2026-ABCDEFGH').fechaContratacion).toBe('2026-12-01');
  });

  it('pide nombre y un mail que parezca mail', () => {
    expect(problema(base)).toBeNull();
    expect(problema({ ...base, nombre: '  ' })).toMatch(/nombre/);
    expect(problema({ ...base, email: 'ana' })).toMatch(/mail/);
  });
});
