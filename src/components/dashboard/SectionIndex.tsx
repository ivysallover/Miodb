import React, { useEffect, useState } from 'react';

/**
 * The sticky index of the "Trabajo" view: one option per section that exists, the current one
 * highlighted. It only lists ids that are actually on the page. It is a solid bar of its own (like the
 * views bar), so whatever scrolls under it never shows through. `top`: where it sticks (under the web
 * header by default; the desktop app has none).
 */

export type IndexItem = { id: string; label: string };

export const SectionIndex: React.FC<{ items: IndexItem[]; isDark: boolean; top?: string }> = ({ items, isDark, top = 'top-16' }) => {
  const [active, setActive] = useState(items[0]?.id);
  const ids = items.map((i) => i.id).join('|');

  useEffect(() => {
    const list = ids.split('|');
    let frame = 0;
    // The section being read is the last one whose top has passed under the sticky bars.
    const pick = () => {
      frame = 0;
      let current = list[0];
      for (const id of list) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 170) current = id;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(pick); };
    pick();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [ids]);

  if (items.length < 2) return null;
  return (
    <nav aria-label="Secciones del panel" className={`sticky ${top} z-30 overflow-x-auto rounded-mio p-1.5 [scrollbar-width:none] print:hidden [&::-webkit-scrollbar]:hidden ${isDark ? 'bg-pal-surface-dark' : 'bg-white'}`}>
      <ul className="flex min-w-max gap-1">
        {items.map((it) => (
          <li key={it.id}>
            <button
              type="button"
              aria-current={active === it.id ? 'true' : undefined}
              onClick={() => {
                setActive(it.id);
                document.getElementById(it.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`min-h-[40px] whitespace-nowrap rounded-mio-sm px-2.5 text-[13px] lg:px-4 lg:text-sm font-bold transition-colors duration-200 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pal-violet ${
                active === it.id
                  ? 'mio-alza bg-pal-violet text-white'
                  : isDark ? 'text-zinc-300 hover:bg-white/[0.08] hover:text-white' : 'text-zinc-600 hover:bg-[rgb(var(--pal-well))] hover:text-zinc-950'
              }`}
            >
              {it.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default SectionIndex;
