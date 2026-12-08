/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Light, professional theme (2026-12-08)
        ink: { DEFAULT: '#0B1B3F', soft: '#1D2939' },
        bg: {
          base: '#FFFFFF',
          surface: '#F7F8FA',
          elevated: '#FFFFFF',
        },
        border: {
          subtle: '#E4E7EC',
          strong: '#D0D5DD',
        },
        brand: {
          predictfun: '#f0b90b',
          polymarket: '#6e40c9',
          kalshi: '#0066cc',
          limitless: '#00b894',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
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
