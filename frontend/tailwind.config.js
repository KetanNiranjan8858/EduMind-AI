import colors from './theme-palette.js';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors,
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      borderRadius: { lg: 'var(--radius)', xl: 'var(--radius)', '2xl': 'var(--panel-radius)' },
      boxShadow: { panel: 'var(--panel-shadow)', float: 'var(--drop-shadow)' }
    },
  },
};
