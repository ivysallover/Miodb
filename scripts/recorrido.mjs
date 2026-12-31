// Recorre MIO como una persona, en Chrome y con el motor de verdad: abre planillas, revisa la limpieza, analiza,
// pasa por cada vista, exporta y vuelve a abrir. Lo que se ve tiene que ser siempre lo mismo y nada puede fallar.
// Después entra a cada página de la web publicada.
//
// Lo corre la CI (`verify.yml`, "recorrido"). Antes: `npm run dev`, `npm run preview` y la app con `MIO_PUENTE=4317`.
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const APP = 'http://localhost:3000/escritorio?puente';
const WEB = 'http://localhost:4173';
const EXPORTADO = '/tmp/mio_recorrido.csv';
const golden = (f) => resolve('desktop/engine/tests/golden', f);
const PLANILLAS = {
  'ejemplo de la app': ['ventas_2025_1er_semestre.csv', 'ventas_2025_2do_semestre.csv', 'clientes.csv', 'productos.csv'].map((f) => resolve('desktop/src-tauri/ejemplos', f)),
  'ventas por día': [golden('csv_analisis/ventas_diarias.csv')],
  'ventas por mes': [golden('csv_analisis/ventas_mensuales.csv')],
  'valores raros': [golden('csv_analisis/valores_raros.csv')],
};
const RUTAS = ['/', '/login', '/terminos', '/privacidad', '/cookies', '/aviso-legal', '/dpa', '/arrepentimiento', '/dashboard'];

const chrome = await chromium.launch({ channel: 'chrome' });

/** Una pestaña nueva, sin nada guardado, que anota todo lo que falla. */
async function tab(browser = chrome) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.text().startsWith('[registro]') && errors.push(m.text()));
  return { page, errors };
}

/** Lo que se lee en la pantalla, sin lo que cambia solo (cuánto tardó). */
const leer = async (page) => (await page.locator('main').innerText()).replace(/ · analizada en [\d,]+ m?s/, '');

async function recorrer(paths) {
  const { page, errors } = await tab();
  await page.addInitScript(([open, save]) => {
    sessionStorage.setItem('mio_puente_abrir', JSON.stringify(open));
    sessionStorage.setItem('mio_puente_guardar', JSON.stringify(save));
  }, [paths, EXPORTADO]);
  await page.goto(APP);
  const tocar = (name) => page.getByRole('button', { name }).first().click();
  const hay = (name) => page.getByRole('button', { name }).first().waitFor({ timeout: 60_000 });
  const visto = {};
  const mirar = async (vista) => {
    await page.waitForTimeout(1500);
    visto[vista] = await leer(page);
    assert.doesNotMatch(visto[vista], /NaN|undefined|Infinity|Error de Ejecución/, vista);
  };

  await tocar(/Elegir planilla/);
  await hay(/^(Está bien, seguir|Analizar)/);
  // Con varias planillas, primero se ve cómo se unen.
  if (paths.length > 1) {
    await mirar('Unión');
    await tocar(/^Analizar/);
    await page.getByRole('button', { name: 'Cancelar' }).first().waitFor({ state: 'detached' });
  }
  await hay(/^(Está bien, seguir|Analizar)/);
  if (await page.getByRole('button', { name: /Está bien, seguir/ }).count()) {
    await mirar('Limpieza');
    await tocar(/Está bien, seguir/);
  }
  await tocar(/^Analizar/);
  await hay(/^Presentación/);
  if (await page.getByRole('button', { name: /^Saltear/ }).count()) await tocar(/^Saltear/);
  for (const vista of ['Presentación', 'Trabajo', 'Tabla dinámica', 'Comparar', 'Toda la planilla']) {
    await tocar(new RegExp(`^${vista}`));
    await mirar(vista);
  }
  rmSync(EXPORTADO, { force: true });
  await tocar(/^Exportar/);
  await page.getByRole('button', { name: /^CSV/ }).or(page.getByRole('menuitem', { name: /^CSV/ })).first().click();
  await page.waitForTimeout(1500);
  visto.CSV = readFileSync(EXPORTADO, 'utf8');
  assert.deepEqual(errors, []);
  await page.context().close();
  return visto;
}

for (const [name, paths] of Object.entries(PLANILLAS)) {
  const first = await recorrer(paths);
  assert.deepEqual(await recorrer(paths), first, `${name}: la segunda vez mostró otra cosa`);
  console.log(`${name}: ${Object.keys(first).join(', ')}`);
}

// También en una compu sin 3D, donde la web se caía entera.
const sin3D = await chromium.launch({ channel: 'chrome', args: ['--disable-3d-apis'] });
for (const [como, browser] of Object.entries({ 'con 3D': chrome, 'sin 3D': sin3D })) {
  for (const ruta of RUTAS) {
    const { page, errors } = await tab(browser);
    await page.goto(WEB + ruta);
    await page.waitForTimeout(3000);
    const texto = await page.locator('body').innerText();
    assert.ok(texto.length > 200 && !texto.includes('Error de Ejecución'), `${ruta} (${como}) no se ve: ${texto.slice(0, 200)}`);
    assert.deepEqual(errors, [], `${ruta} (${como})`);
    await page.context().close();
  }
  console.log(`web ${como}: ${RUTAS.length} páginas`);
}
await Promise.all([chrome.close(), sin3D.close()]);
