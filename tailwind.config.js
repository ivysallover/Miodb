/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./dashboard-ia/frontend/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // La paleta de la app de escritorio y del resultado (`globals.css`): cambia entera con `paleta-sobria`.
        pal: {
          'violet': 'rgb(var(--pal-violet) / <alpha-value>)',
          'violet-strong': 'rgb(var(--pal-violet-strong) / <alpha-value>)',
          'violet-text': 'rgb(var(--pal-violet-text) / <alpha-value>)',
          'violet-deep': 'rgb(var(--pal-violet-deep) / <alpha-value>)',
          'lavender': 'rgb(var(--pal-lavender) / <alpha-value>)',
          'lavender-2': 'rgb(var(--pal-lavender-2) / <alpha-value>)',
          'lavender-3': 'rgb(var(--pal-lavender-3) / <alpha-value>)',
          'soft': 'rgb(var(--pal-soft) / <alpha-value>)',
          'soft-2': 'rgb(var(--pal-soft-2) / <alpha-value>)',
          'soft-3': 'rgb(var(--pal-soft-3) / <alpha-value>)',
          'soft-4': 'rgb(var(--pal-soft-4) / <alpha-value>)',
          'soft-5': 'rgb(var(--pal-soft-5) / <alpha-value>)',
          'mute': 'rgb(var(--pal-mute) / <alpha-value>)',
          'on-dark': 'rgb(var(--pal-on-dark) / <alpha-value>)',
          'on-dark-2': 'rgb(var(--pal-on-dark-2) / <alpha-value>)',
          'lime': 'rgb(var(--pal-lime) / <alpha-value>)',
          'lime-hover': 'rgb(var(--pal-lime-hover) / <alpha-value>)',
          'night': 'rgb(var(--pal-night) / <alpha-value>)',
          'night-2': 'rgb(var(--pal-night-2) / <alpha-value>)',
          'night-3': 'rgb(var(--pal-night-3) / <alpha-value>)',
          'night-4': 'rgb(var(--pal-night-4) / <alpha-value>)',
          'night-5': 'rgb(var(--pal-night-5) / <alpha-value>)',
          'night-6': 'rgb(var(--pal-night-6) / <alpha-value>)',
          'ink': 'rgb(var(--pal-ink) / <alpha-value>)',
          'surface-dark': 'rgb(var(--pal-surface-dark) / <alpha-value>)',
          'sage': 'rgb(var(--pal-sage) / <alpha-value>)',
          'sage-dark': 'rgb(var(--pal-sage-dark) / <alpha-value>)',
          'shade': 'rgb(var(--pal-shade) / <alpha-value>)',
          'shade-dark': 'rgb(var(--pal-shade-dark) / <alpha-value>)',
          'surface-dark-2': 'rgb(var(--pal-surface-dark-2) / <alpha-value>)',
        },
        mio: {
          lime: '#bdf559',
          'lime-hover': '#c8ff6a',
          violet: '#602cd1', // WCAG 2.1 AA compliant (>= 4.5:1 against light surfaces)
          'violet-light': '#7647eb',
          'violet-deep': '#3d1f8a', // Deep violet for surfaces & dark shadow accents
          'violet-muted': 'rgba(118, 71, 235, 0.1)',
          surface: '#ffffff',
          paper: '#faf8f5',
          obsidian: '#0b0914',
          'hairline-dark': 'rgba(255, 255, 255, 0.08)',
          'hairline-light': 'rgba(0, 0, 0, 0.07)',
          dark: '#111111',
          black: '#111111',
          border: '#111111',
          cyan: '#0ea5e9',
          amber: '#f59e0b',
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['"Climate Crisis"', 'sans-serif'],
        climate: ['"Climate Crisis"', 'sans-serif'],
        wellfleet: ['Wellfleet', 'monospace'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      fontSize: {
        'display-hero': ['clamp(2.75rem, 5.5vw, 4.75rem)', { lineHeight: '1.02', letterSpacing: '-0.04em' }],
        'display-manifesto': ['clamp(2.25rem, 4.5vw, 4rem)', { lineHeight: '1.05', letterSpacing: '-0.035em' }],
        'display-section': ['clamp(2rem, 3.8vw, 3.25rem)', { lineHeight: '1.1', letterSpacing: '-0.03em' }],
        'headline-card': ['clamp(1.15rem, 1.6vw, 1.4rem)', { lineHeight: '1.25', letterSpacing: '-0.02em' }],
        'telemetry-metric': ['clamp(2.2rem, 3.5vw, 3.2rem)', { lineHeight: '1', letterSpacing: '-0.04em' }],
        'label-mono': ['0.75rem', { lineHeight: '1.4', letterSpacing: '0.12em' }],
        'body-lead': ['clamp(1.125rem, 1.5vw, 1.25rem)', { lineHeight: '1.6', letterSpacing: '-0.015em' }],
      },
      borderRadius: {
        // One knob for the whole landing: containers are soft, data stays mechanical (rounded-none).
        mio: 'var(--mio-radius)',
        'mio-sm': 'calc(var(--mio-radius) * 0.6)',
      },
      boxShadow: {
        'neo-sm': '2px 2px 0px #111111',
        'neo-md': '4px 4px 0px #111111',
        'neo-lg': '6px 6px 0px #111111',
        'neo-xl': '8px 8px 0px #111111',
        'neo-2xl': '12px 12px 0px #111111',
        'neo-lime': '4px 4px 0px #bdf559',
        'neo-violet': '4px 4px 0px #602cd1',
      },
      spacing: {
        'section-standard': '7rem',
        'section-deep': '11rem',
        'section-hero': '8.5rem',
      },
    },
  },
  // Hover styles only where a pointer can hover: a tap on a phone no longer leaves the card "hovered".
  future: { hoverOnlyWhenSupported: true },
  plugins: [],
}
