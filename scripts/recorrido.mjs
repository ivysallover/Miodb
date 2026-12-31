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

const chrome = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });

/** Una pestaña nueva, sin nada guardado, que anota todo lo que falla. */
async function tab(browser = chrome, quieto = true) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: quieto ? 'reduce' : 'no-preference' })).newPage();
  // El recorrido de bienvenida tapa la pantalla cuando aparece: se saltea, como haría cualquiera.
  await page.addLocatorHandler(page.getByRole('button', { name: /^Saltear/ }).first(), (b) => b.click());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.text().startsWith('[registro]') && errors.push(m.text()));
  return { page, errors };
}

/** Lo que se lee en la pantalla, sin lo que cambia solo (cuánto tardó, o que se abrió de lo guardado). */
const leer = async (page) => (await page.locator('main').innerText()).replace(/ · (analizada en [\d,]+ m?s|abierto de lo guardado)/, '');

async function recorrer(paths) {
  const { page, errors } = await tab();
  await page.addInitScript(([open, save]) => {
    sessionStorage.setItem('mio_puente_abrir', JSON.stringify(open));
    sessionStorage.setItem('mio_puente_guardar', JSON.stringify(save));
  }, [paths, EXPORTADO]);
  await page.goto(APP);
  // Por el texto y no por el rol: las vistas son pestañas y el menú de exportar, opciones.
  const boton = (texto) => page.locator('button:visible').filter({ hasText: new RegExp(`^\\s*(${texto})`) }).first();
  const tocar = (texto) => boton(texto).click();
  const hay = (texto) => boton(texto).waitFor({ timeout: 60_000 });
  const visto = {};
  const mirar = async (vista) => {
    await page.waitForTimeout(1500);
    visto[vista] = await leer(page);
    assert.doesNotMatch(visto[vista], /NaN|undefined|Infinity|Algo se trabó/, vista);
  };

  await tocar('Elegir planilla');
  await hay('Está bien, seguir|Analizar|Presentación');
  // Ya analizada antes, se abre directo en su resultado. Si no, se elige qué analizar.
  if (!(await boton('Presentación').count())) {
    // Con varias planillas, primero se ve cómo se unen.
    if (paths.length > 1) {
      await mirar('Unión');
      await tocar('Analizar');
      await hay('Volver');
    }
    await page.waitForTimeout(1500);
    if (await boton('Está bien, seguir').count()) {
      await mirar('Limpieza');
      await tocar('Está bien, seguir');
    }
    await tocar('Elegir qué analizar');
    await tocar('Analizar (?!esta)');
    await hay('Presentación');
  }
  for (const vista of ['Presentación', 'Trabajo', 'Tabla dinámica', 'Comparar', 'Toda la planilla']) {
    await tocar(vista);
    await mirar(vista);
  }
  rmSync(EXPORTADO, { force: true });
  await tocar('Exportar');
  await tocar('CSV');
  await page.waitForTimeout(1500);
  visto.CSV = readFileSync(EXPORTADO, 'utf8');
  assert.deepEqual(errors, []);
  await page.context().close();
  return visto;
}

/** Cada paso sigue aunque otro falle: al final se ve todo junto. */
const probar = async (name, work) => {
  try {
    console.log(`bien   ${name}: ${await work()}`);
  } catch (e) {
    process.exitCode = 1;
    console.error(`FALLA  ${name}: ${e.message}`);
  }
};

for (const [name, paths] of Object.entries(PLANILLAS)) {
  await probar(name, async () => {
    const first = await recorrer(paths);
    for (const [vista, texto] of Object.entries(await recorrer(paths))) {
      assert.equal(texto, first[vista], `al volver a abrirla, ${vista} muestra otra cosa`);
    }
    return Object.keys(first).join(', ');
  });
}

/** Entra a una página de la web, mira que se vea y guarda una captura. */
async function web(ruta, como, browser) {
  const { page, errors } = await tab(browser, false);
  await page.goto(WEB + ruta);
  await page.waitForTimeout(4000);
  const hay3D = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  assert.equal(hay3D, como !== 'sin 3D', 'el navegador no quedó como se esperaba');
  if (ruta === '/dashboard') {
    await page.getByRole('button', { name: 'Ver el ejemplo' }).click();
    await page.getByRole('heading', { name: 'Planilla de ejemplo' }).waitFor();
  }
  // Si la placa corta el 3D con la página abierta, sigue con la versión quieta.
  if (como === '3D cortado') {
    await page.evaluate(() => document.querySelectorAll('canvas').forEach((c) => (c.getContext('webgl2') ?? c.getContext('webgl'))?.getExtension('WEBGL_lose_context')?.loseContext()));
    await page.waitForTimeout(1500);
  }
  const texto = await page.locator('body').innerText();
  await page.screenshot({ path: `capturas/${como}${ruta === '/' ? '/portada' : ruta}.png` });
  assert.ok(texto.length > 200 && !texto.includes('Algo se trabó'), `no se ve: ${texto.slice(0, 200)}`);
  assert.deepEqual(errors, []);
  await page.context().close();
  return `${texto.length} letras`;
}
// Sin 3D (aceleración apagada, una placa vieja) la web se caía entera.
const sin3D = await chromium.launch({ channel: 'chrome', args: ['--disable-3d-apis'] });
for (const [como, browser] of [['con 3D', chrome], ['3D cortado', chrome], ['sin 3D', sin3D]]) {
  for (const ruta of RUTAS) await probar(`${ruta} ${como}`, () => web(ruta, como, browser));
}
await Promise.all([chrome.close(), sin3D.close()]);
