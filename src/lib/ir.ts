/** Va a otra página del sitio sin recargar (la escucha `App.tsx`). */
export const ir = (path: string) => {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};
