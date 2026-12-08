/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Theme colours come from CSS variables in src/index.css (:root).
        white: 'rgb(var(--c-white) / <alpha-value>)',
        ink: { DEFAULT: 'rgb(var(--c-ink) / <alpha-value>)', soft: 'rgb(var(--c-ink-soft) / <alpha-value>)' },
        slate: { 50: 'rgb(var(--c-slate-50) / <alpha-value>)', 100: 'rgb(var(--c-slate-100) / <alpha-value>)', 200: 'rgb(var(--c-slate-200) / <alpha-value>)', 300: 'rgb(var(--c-slate-300) / <alpha-value>)', 400: 'rgb(var(--c-slate-400) / <alpha-value>)', 500: 'rgb(var(--c-slate-500) / <alpha-value>)', 600: 'rgb(var(--c-slate-600) / <alpha-value>)', 700: 'rgb(var(--c-slate-700) / <alpha-value>)', 800: 'rgb(var(--c-slate-800) / <alpha-value>)', 900: 'rgb(var(--c-slate-900) / <alpha-value>)' },
        indigo: { 50: 'rgb(var(--c-accent-50) / <alpha-value>)', 100: 'rgb(var(--c-accent-100) / <alpha-value>)', 200: 'rgb(var(--c-accent-200) / <alpha-value>)', 300: 'rgb(var(--c-accent-300) / <alpha-value>)', 500: 'rgb(var(--c-accent-500) / <alpha-value>)', 600: 'rgb(var(--c-accent-600) / <alpha-value>)', 700: 'rgb(var(--c-accent-700) / <alpha-value>)', 800: 'rgb(var(--c-accent-800) / <alpha-value>)', 900: 'rgb(var(--c-accent-900) / <alpha-value>)' },
        violet: { 600: 'rgb(var(--c-accent-2) / <alpha-value>)' },
        blue: { 600: 'rgb(var(--c-accent-3) / <alpha-value>)' },
        green: { 50: 'rgb(var(--c-green-50) / <alpha-value>)', 100: 'rgb(var(--c-green-100) / <alpha-value>)', 200: 'rgb(var(--c-green-200) / <alpha-value>)', 500: 'rgb(var(--c-green-500) / <alpha-value>)', 600: 'rgb(var(--c-green-600) / <alpha-value>)', 700: 'rgb(var(--c-green-700) / <alpha-value>)' },
        emerald: { 50: 'rgb(var(--c-green-50) / <alpha-value>)', 100: 'rgb(var(--c-green-100) / <alpha-value>)' },
        amber: { 50: 'rgb(var(--c-amber-50) / <alpha-value>)', 100: 'rgb(var(--c-amber-100) / <alpha-value>)', 200: 'rgb(var(--c-amber-200) / <alpha-value>)', 500: 'rgb(var(--c-amber-500) / <alpha-value>)', 700: 'rgb(var(--c-amber-700) / <alpha-value>)', 800: 'rgb(var(--c-amber-800) / <alpha-value>)' },
        rose: { 50: 'rgb(var(--c-rose-50) / <alpha-value>)', 100: 'rgb(var(--c-rose-100) / <alpha-value>)', 200: 'rgb(var(--c-rose-200) / <alpha-value>)', 500: 'rgb(var(--c-rose-500) / <alpha-value>)', 600: 'rgb(var(--c-rose-600) / <alpha-value>)', 700: 'rgb(var(--c-rose-700) / <alpha-value>)', 800: 'rgb(var(--c-rose-800) / <alpha-value>)' },
        cyan: { 50: 'rgb(var(--c-cyan-50) / <alpha-value>)', 100: 'rgb(var(--c-cyan-100) / <alpha-value>)', 200: 'rgb(var(--c-cyan-200) / <alpha-value>)', 700: 'rgb(var(--c-cyan-700) / <alpha-value>)' },
        sky: { 50: 'rgb(var(--c-sky-50) / <alpha-value>)', 100: 'rgb(var(--c-sky-100) / <alpha-value>)', 200: 'rgb(var(--c-sky-200) / <alpha-value>)', 700: 'rgb(var(--c-sky-700) / <alpha-value>)' },
        orange: { 50: 'rgb(var(--c-orange-50) / <alpha-value>)', 100: 'rgb(var(--c-orange-100) / <alpha-value>)', 200: 'rgb(var(--c-orange-200) / <alpha-value>)', 600: 'rgb(var(--c-orange-600) / <alpha-value>)' },
        bg: { base: 'rgb(var(--c-bg-base) / <alpha-value>)', surface: 'rgb(var(--c-bg-surface) / <alpha-value>)', elevated: 'rgb(var(--c-bg-elevated) / <alpha-value>)' },
        border: { subtle: 'rgb(var(--c-border-subtle) / <alpha-value>)', strong: 'rgb(var(--c-border-strong) / <alpha-value>)' },
        brand: {
          predictfun: '#f0b90b',
          polymarket: '#6e40c9',
          kalshi: '#0066cc',
          limitless: '#00b894',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Archivo', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'SF Mono', 'Consolas', 'monospace'],
      },
      animation: {
        'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'gradient': 'gradient 8s ease infinite',
      },
      keyframes: {
        gradient: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
    },
  },
  plugins: [],
};
