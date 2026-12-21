#!/usr/bin/env node
/**
 * Graba el ejemplo de la web (`/ejemplo`): le pide al motor de verdad todo lo que las pantallas de la app
 * le pueden pedir sobre las planillas de ejemplo, y lo guarda en `public/data/ejemplo/`. La página lo
 * contesta desde ahí (`src/components/ejemplo/grabado.ts`), sin servidor. Ningún número se escribe a mano.
 *
 * Correrlo de nuevo cuando cambie el motor, con la app de prueba abierta en una carpeta VACÍA:
 *   cd desktop && cargo build -p mio-desktop
 *   MIO_PUENTE=4317 MIO_PUENTE_DATOS=$(mktemp -d) target.nosync/debug/mio-desktop
 *   node scripts/grabar_ejemplo.mjs
 */
import { request } from 'node:http';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/data/ejemplo');
const PORT = Number(process.env.MIO_PUENTE ?? 4317);
/** Cuántos pedidos a la vez. */
const AT_ONCE = 4;

/** Un pedido al motor por el puente (`desktop/src-tauri/src/puente.rs`), que solo contesta al servidor de desarrollo. */
const call = (cmd, args = {}) =>
  new Promise((done, fail) => {
    const body = JSON.stringify({ cmd, args });
    const headers = { origin: 'http://localhost:3000', 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) };
    const req = request({ host: '127.0.0.1', port: PORT, path: '/invoke', method: 'POST', headers }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (d) => (text += d));
      res.on('end', () => {
        const value = JSON.parse(text || 'null');
        if (res.statusCode === 200) done(value);
        else fail(Object.assign(new Error(`${cmd}: ${value?.error ?? res.statusCode}`), { motivo: value?.error }));
      });
    });
    req.on('error', fail);
    req.end(body);
  });

/** Lo mismo, pero si el motor dice que no se puede (y por qué), se graba eso: la pantalla lo muestra igual que la app. */
const ask = (cmd, args) => call(cmd, args).catch((e) => {
  if (!e.motivo) throw e;
  return { error: e.motivo };
});

/** Hace todas las tareas, de a `AT_ONCE`. */
const all = async (tasks) => {
  const queue = [...tasks];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let task = queue.shift(); task; task = queue.shift()) await task();
  }));
};

const save = (name, value) => {
  const text = JSON.stringify(value);
  if (/\/(root|home|Users)\//.test(text)) throw new Error(`${name} trae una carpeta de esta compu`);
  mkdirSync(dirname(join(out, name)), { recursive: true });
  writeFileSync(join(out, name), text);
  return text.length;
};

if ((await call('proyectos')).length) throw new Error('La carpeta de datos no está vacía: abrí la app con MIO_PUENTE_DATOS en una carpeta nueva.');
rmSync(out, { recursive: true, force: true });

const paths = await call('ejemplo');
const union = await call('revisar_union', { paths, union: null });
const abrir = await call('abrir_varias', { paths, union: null });
const columnas = abrir.elegir.columnas.map((c) => c.nombre);
const vista = await call('vista_general');
const campos = await call('campos');

// Un análisis por columna, de a uno (la app hace uno por vez).
const numeros = campos.columnas.filter((c) => c.tipo === 'numérica').map((c) => c.nombre);
const porQue = {};
for (const [i, columna] of columnas.entries()) {
  const analisis = await call('analizar', { columna });
  delete analisis.cambios;
  save(`analisis/${i}.json`, analisis);
  for (const comparacion of analisis.analisis.variation?.comparaciones ?? []) {
    porQue[`${columna}|${comparacion}`] = await call('por_que_cambio', { objetivo: columna, comparacion });
  }
}
const [proyecto] = await call('proyectos');

// Los mismos criterios que las pantallas (`Selector.tsx`, `Comparar.tsx`): por qué se puede agrupar y qué comparar.
const grupos = campos.columnas.filter((c) => c.desde || (c.valores?.length && (c.tipo !== 'numérica' || c.valores.length <= 31)));
const fechas = new Set(campos.columnas.filter((c) => c.desde).map((c) => c.nombre));
const comparables = campos.columnas.filter((c) => c.tipo !== 'numérica' && c.valores?.length >= 2);

const tablas = grupos.map(() => ({}));
const comparar = comparables.map(() => ({}));
const filas = comparables.map((f) => ({ sumas: {} }));
const tareas = [];
for (const [i, f] of grupos.entries()) {
  for (const columna of ['', ...grupos.map((g) => g.nombre).filter((n) => n !== f.nombre)]) {
    const periodos = fechas.has(f.nombre) || fechas.has(columna) ? ['dia', 'semana', 'mes', 'trimestre', 'anio'] : [''];
    for (const periodo of periodos) {
      for (const [valor, calculo] of [['', ''], ...numeros.flatMap((n) => ['suma', 'promedio', 'maximo', 'minimo'].map((c) => [n, c]))]) {
        const pedido = { filas: f.nombre, columnas: columna, valor, calculo: calculo || 'suma', periodo: periodo || 'mes' };
        tareas.push(async () => {
          tablas[i][[columna, valor, calculo, periodo].join('|')] = await ask('tabla_dinamica', { pedido });
        });
      }
    }
  }
}
for (const [i, f] of comparables.entries()) {
  const valores = f.valores.map(([v]) => v);
  for (const a of valores) for (const b of valores) {
    if (a === b) continue;
    for (const objetivo of ['', ...numeros]) {
      tareas.push(async () => {
        comparar[i][[a, b, objetivo].join('|')] = await ask('comparar', { columna: f.nombre, a, b, objetivo: objetivo || null });
      });
    }
  }
  // Las filas son las mismas sea cual sea la columna analizada: solo cambia la suma, y solo si es un número.
  for (const objetivo of numeros) {
    tareas.push(async () => {
      const { columnas: titulos, grupos: partes } = await call('filas', { columna: f.nombre, valores, objetivo });
      filas[i].columnas = titulos;
      filas[i].grupos = partes.map(({ valor, filas: cuantas, muestra }) => ({ valor, filas: cuantas, muestra }));
      filas[i].sumas[objetivo] = partes.map((g) => g.suma);
    });
  }
}
await all(tareas);

const { version } = JSON.parse(readFileSync(join(root, 'desktop/src-tauri/tauri.conf.json'), 'utf8'));
const nombres = paths.map((p) => basename(p));
const tamanos = {
  base: save('base.json', {
    version,
    planillas: nombres,
    union, abrir, vista, campos, porQue,
    proyecto: { ...proyecto, path: nombres[0], archivos: nombres },
    columnas,
    grupos: grupos.map((g) => g.nombre),
    fechas: [...fechas],
    comparables: comparables.map((c) => c.nombre),
  }),
  // Lo que muestra la portada (`DecisionDOM`): solo por qué cambió el último mes.
  porque: save('porque.json', porQue[`${numeros.includes('monto') ? 'monto' : numeros[0]}|mes`]),
  filas: filas.reduce((n, t, i) => n + save(`filas/${i}.json`, t), 0),
  tablas: tablas.reduce((n, t, i) => n + save(`tablas/${i}.json`, t), 0),
  comparar: comparar.reduce((n, t, i) => n + save(`comparar/${i}.json`, t), 0),
};
console.log(`${tareas.length + columnas.length} respuestas grabadas (letras por parte: ${JSON.stringify(tamanos)}).`);
