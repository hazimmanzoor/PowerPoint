import type { Config } from 'tailwindcss';

/** Colours live as CSS variables in src/app/globals.css, so one class works in both themes. */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: token('canvas'),
        surface: token('surface'),
        sunken: token('sunken'),
        hover: token('hover'),
        ink: { DEFAULT: token('ink'), 2: token('ink-2'), 3: token('ink-3') },
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        field: token('field'),
        primary: { DEFAULT: token('primary'), hover: token('primary-hover') },
        'on-primary': token('on-primary'),
        accent: { DEFAULT: token('accent'), mark: token('accent-mark'), soft: token('accent-soft') },
        success: { DEFAULT: token('success'), soft: token('success-soft') },
        warning: { DEFAULT: token('warning'), soft: token('warning-soft') },
        danger: { DEFAULT: token('danger'), soft: token('danger-soft') },
        'on-danger': token('on-danger'),
        info: { DEFAULT: token('info'), soft: token('info-soft') },
        nav: {
          DEFAULT: token('nav'),
          ink: token('nav-ink'),
          muted: token('nav-muted'),
          line: token('nav-line'),
          hover: token('nav-hover'),
          active: token('nav-active'),
          'active-ink': token('nav-active-ink'),
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['var(--font-display)', '"Bodoni 72"', 'Didot', 'Georgia', 'serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],
        '13': ['0.8125rem', { lineHeight: '1.25rem' }],
        '15': ['0.9375rem', { lineHeight: '1.375rem' }],
      },
      letterSpacing: { caps: '0.1em' },
      borderRadius: { DEFAULT: '0.25rem', sm: '0.1875rem', md: '0.375rem', lg: '0.5rem', xl: '0.75rem' },
      boxShadow: {
        pop: '0 16px 40px -12px rgb(10 10 10 / 0.22), 0 2px 8px rgb(10 10 10 / 0.06)',
        lift: '0 1px 2px rgb(10 10 10 / 0.05)',
      },
      transitionTimingFunction: { out: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      maxWidth: { page: '86rem' },
      keyframes: {
        enter: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
        drawer: { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        shimmer: { from: { backgroundPosition: '200% 0' }, to: { backgroundPosition: '-200% 0' } },
        progress: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(350%)' } },
      },
      animation: {
        enter: 'enter 280ms cubic-bezier(0.22, 1, 0.36, 1) both',
        fade: 'fade 180ms ease-out both',
        drawer: 'drawer 260ms cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.8s linear infinite',
        progress: 'progress 1.2s cubic-bezier(0.4, 0, 0.2, 1) infinite',
      },
    },
  },
  plugins: [],
};
export default config;
