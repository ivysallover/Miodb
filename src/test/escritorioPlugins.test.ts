import { afterEach, expect, it, vi } from 'vitest';
import { desktop } from '@/components/escritorio/desktop';

/** La app de Tauri: los plugins cuelgan de `__TAURI__` como no enumerables, igual que en la ventana de verdad. */
const tauri = (invoke: unknown, dialog: unknown) => {
  const app = { core: { invoke } };
  Object.defineProperty(app, 'dialog', { value: dialog });
  vi.stubGlobal('window', { __TAURI__: app });
};

afterEach(() => vi.unstubAllGlobals());

it('elegir planilla y guardar abren el diálogo del sistema', async () => {
  tauri(vi.fn(), { open: async () => ['/ventas.csv'], save: async () => '/ventas.xlsx' });
  expect(await desktop.choose()).toEqual(['/ventas.csv']);
  expect(await desktop.saveAs('ventas.xlsx')).toBe('/ventas.xlsx');
});

it('los errores del motor llegan con comillas comunes', async () => {
  tauri(() => Promise.reject('No encontré «monto».'), {});
  await expect(desktop.overview()).rejects.toBe('No encontré "monto".');
});
