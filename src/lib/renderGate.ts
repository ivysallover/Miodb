import { VEIL_ATTRIBUTE, isVeiled } from './velo';

/**
 * renderGate — pauses a requestAnimationFrame loop while its host element is
 * off-screen or the browser tab is hidden, and resumes it automatically.
 *
 * Why: every WebGL canvas on the landing keeps its own renderer. Without a gate
 * they all burn GPU time even when scrolled far out of view, which is what drags
 * FPS down on the M2 and on mobile.
 *
 * Usage:
 *   const stop = startGatedLoop(container, (dt, elapsed) => { ...render... });
 *   // cleanup: stop();
 *
 * `options.fps` caps the frame rate (a slow background does not need 120 frames a second on a
 * ProMotion screen) and `options.focus` also pauses while the window is not focused (the desktop
 * app's background, while you work in another app) or behind an open dialog (`Velo`).
 */
export function startGatedLoop(
  element: Element,
  frame: (dt: number, elapsed: number) => void,
  rootMargin = '120px',
  options: { fps?: number; focus?: boolean } = {}
): () => void {
  let rafId = 0;
  let running = false;
  let inView = true;
  let tabVisible = !document.hidden;
  let focused = !options.focus || (document.hasFocus() && !isVeiled());
  let last = 0;
  let elapsed = 0;
  // A little under the frame length, so a 60 Hz screen still gets every other frame at 30 fps.
  const step = options.fps ? 1000 / options.fps - 2 : 0;

  const tick = (now: number) => {
    rafId = requestAnimationFrame(tick);
    if (now - last < step) return;
    // Clamp dt so a long pause (tab switch, scroll far away) never causes a jump.
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    elapsed += dt;
    frame(dt, elapsed);
  };

  const sync = () => {
    const shouldRun = inView && tabVisible && focused;
    if (shouldRun && !running) {
      running = true;
      last = performance.now();
      rafId = requestAnimationFrame(tick);
    } else if (!shouldRun && running) {
      running = false;
      cancelAnimationFrame(rafId);
    }
  };

  const observer = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      sync();
    },
    { rootMargin }
  );
  observer.observe(element);

  const onVisibility = () => {
    tabVisible = !document.hidden;
    sync();
  };
  document.addEventListener('visibilitychange', onVisibility);
  const onFocus = () => {
    focused = document.hasFocus() && !isVeiled();
    sync();
  };
  const veil = new MutationObserver(onFocus);
  if (options.focus) {
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onFocus);
    veil.observe(document.documentElement, { attributes: true, attributeFilter: [VEIL_ATTRIBUTE] });
  }

  sync();

  return () => {
    running = false;
    cancelAnimationFrame(rafId);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('blur', onFocus);
    veil.disconnect();
  };
}
