import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SIN_FILTRO, SIN_GRABAR, motorGrabado } from '@/components/ejemplo/grabado';
import { firstPivot } from '@/components/escritorio/TablaDinamica';
import { firstCompare } from '@/components/escritorio/Comparar';
import { groupable, numeric } from '@/components/escritorio/Selector';
import { normalizeAnalysisResponse } from '@/lib/api';
import type { Comparison, Fields, Opened, PivotTable, Project, Rows } from '@/components/escritorio/desktop';

/** El motor del ejemplo, leyendo lo grabado del disco. */
const motor = () => {
  const falta = vi.fn();
  const emitir = vi.fn();
  const traer = async (archivo: string) => JSON.parse(readFileSync(`public/data/ejemplo/${archivo}`, 'utf8'));
  return { pedir: motorGrabado({ traer, falta, emitir, paso: 0 }) as (cmd: string, args?: any) => Promise<any>, falta, emitir };
};

describe('el ejemplo de la web', () => {
  it('abre el proyecto ya analizado', async () => {
    const { pedir } = motor();
    const [p]: Project[] = await pedir('proyectos');
    const { listo } = await pedir('abrir_varias', { paths: p.archivos });
    const r = normalizeAnalysisResponse((listo as Opened).analisis);
    expect(r.targetCol).toBe('monto');
    expect(r.charts.length).toBeGreaterThan(0);
  });

  it('analiza cada columna que se puede elegir y muestra las etapas', async () => {
    const { pedir, emitir } = motor();
    await pedir('borrar_proyecto', { id: 'x' });
    expect(await pedir('proyectos')).toEqual([]);
    const { elegir } = await pedir('abrir_varias', { paths: [] });
    for (const c of elegir.columnas) {
      const o: Opened = await pedir('analizar', { columna: c.nombre });
      expect(normalizeAnalysisResponse(o.analisis).targetCol).toBe(c.nombre);
    }
    expect(emitir).toHaveBeenCalledWith('progreso', { etapa: 'pronostico', avance: null });
  });

  it('tiene todas las tablas y comparaciones que se pueden pedir', async () => {
    const { pedir } = motor();
    const campos: Fields = await pedir('campos');
    const grupos = campos.columnas.filter(groupable).map((c) => c.nombre);
    const valores = ['', ...campos.columnas.filter(numeric).map((c) => c.nombre)];
    let tablas = 0;
    for (const filas of grupos) for (const columnas of ['', ...grupos.filter((g) => g !== filas)]) for (const valor of valores) {
      for (const calculo of ['suma', 'promedio', 'maximo', 'minimo']) for (const periodo of ['dia', 'semana', 'mes', 'trimestre', 'anio']) {
        const r = await pedir('tabla_dinamica', { pedido: { filas, columnas, valor, calculo, periodo } }).catch((e: Error) => e.message);
        // El motor no arma tablas con demasiados períodos: eso también está grabado, con su motivo.
        if (typeof r === 'string') expect(r).toMatch(/períodos/);
        else expect((r as PivotTable).filas).toBe(filas);
        tablas++;
      }
    }
    expect(tablas).toBeGreaterThan(1000);
    for (const c of campos.columnas.filter((x) => !numeric(x) && (x.valores?.length ?? 0) >= 2)) {
      const v = c.valores!.map(([x]) => x);
      for (const a of v) for (const b of v) if (a !== b) for (const objetivo of valores) {
        const r: Comparison = await pedir('comparar', { columna: c.nombre, a, b, objetivo: objetivo || null });
        expect([r.a.valor, r.b.valor]).toEqual([a, b]);
      }
    }
  });

  it('las partes suman el total y coinciden con las filas de cada valor', async () => {
    const { pedir } = motor();
    const campos: Fields = await pedir('campos');
    const pedido = { ...firstPivot(campos, 'monto')!, filas: 'ciudad' };
    const t: PivotTable = await pedir('tabla_dinamica', { pedido });
    expect(t.total_filas.reduce<number>((n, x) => n + (x ?? 0), 0)).toBeCloseTo(t.total!, 0);
    const r: Rows = await pedir('filas', { columna: 'ciudad', valores: ['Rosario'], objetivo: 'monto' });
    expect(r.grupos[0].suma).toBeCloseTo(t.total_filas[t.etiquetas_filas.indexOf('Rosario')]!, 0);
    const c = firstCompare(campos, 'monto')!;
    await expect(pedir('comparar', c)).resolves.toBeTruthy();
  });

  it('lo que no puede hacer lo dice, y no se guarda nada de una conexión', async () => {
    const { pedir, falta } = motor();
    await expect(pedir('filtrar', {})).rejects.toThrow(SIN_FILTRO);
    await expect(pedir('exportar', {})).rejects.toThrow(SIN_GRABAR);
    await expect(pedir('guardar_conexion', { conexion: {}, contrasena: 'x' })).rejects.toThrow(/no se conecta/);
    expect(falta).toHaveBeenCalledWith('base');
    expect(await pedir('conexiones')).toEqual([]);
  });
});
