import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

/** Todo lo de `public/` se sube y se publica: cada archivo tiene que usarse en algún lado. */
const tree = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => `${e.parentPath}/${e.name}`);

/** Los que pide el navegador, un buscador o Cloudflare por su nombre, y los que se arman con el estado del bot. */
const PEDIDOS_POR_NOMBRE = /(_headers|robots\.txt|sitemap\.xml|\.DS_Store|renders\/mio_\w+_jacaranda\.png)$/;

it('no se publica ningún archivo que nadie use', () => {
  const code = [...tree('src').filter((f) => /\.(tsx?|css|glsl)$/.test(f) && !f.includes('/test/')), ...tree('scripts').filter((f) => f.endsWith('.py')), 'index.html', 'public/tema.js'].map((f) => readFileSync(f, 'utf8')).join('\n');
  expect(tree('public').filter((f) => !PEDIDOS_POR_NOMBRE.test(f) && !code.includes(f.split('/').pop()!))).toEqual([]);
});
