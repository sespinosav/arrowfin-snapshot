/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: '#0a0d14',
          panel: '#11151f',
          raised: '#1a2030',
        },
        accent: {
          violet: '#7c5cff',
          cyan: '#22d3ee',
          lime: '#a7f432',
          amber: '#fbbf24',
          rose: '#fb7185',
        },
        risk: {
          ok: '#34d399',
          warn: '#fbbf24',
          danger: '#ef4444',
        },
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(124, 92, 255, 0.35)',
        'glow-danger': '0 0 32px rgba(239, 68, 68, 0.45)',
      },
      keyframes: {
        pulseDanger: {
          '0%, 100%': { boxShadow: '0 0 0 rgba(239,68,68,0.5)' },
          '50%':      { boxShadow: '0 0 32px rgba(239,68,68,0.9)' },
        },
        flash: {
          '0%':   { backgroundColor: 'rgba(124,92,255,0.35)' },
          '100%': { backgroundColor: 'transparent' },
        },
      },
      animation: {
        pulseDanger: 'pulseDanger 1.4s ease-in-out infinite',
        flash: 'flash 1.2s ease-out 1',
      },
    },
  },
  plugins: [],
};
