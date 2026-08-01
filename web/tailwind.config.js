/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // The monochrome accent (formerly hard white) is driven by a CSS
        // variable so server owners can recolor it via Config.Theme.AccentColor.
        // Every text-white / bg-white / border-white/[x] utility follows this.
        white: 'rgb(var(--nexdev-accent-rgb, 255 255 255) / <alpha-value>)',
        // Readable foreground that sits ON an accent fill (primary buttons,
        // badges). Black for light accents, white for dark — computed at runtime.
        'accent-fg': 'rgb(var(--nexdev-accent-fg, 9 9 11) / <alpha-value>)',
        nexdev: {
          // Solid Mantine dark scale — no alpha washes anywhere.
          bg: '#141517',
          surface: '#1a1b1e',
          card: '#25262b',
          elevated: '#2c2e33',
          hover: '#2c2e33',
          active: '#373a40',
          border: '#2c2e33',
          'border-light': '#373a40',
          'border-bright': '#5c5f66',
          dim: '#5c5f66',
          muted: '#909296',
          subtle: '#c1c2c5',
          text: '#c1c2c5',
          // "bright" = the accent itself (headings, key labels theme with it).
          bright: 'rgb(var(--nexdev-accent-rgb, 255 255 255) / <alpha-value>)',
          accent: 'rgb(var(--nexdev-accent-rgb, 255 255 255) / <alpha-value>)',
          'accent-soft': 'rgb(var(--nexdev-accent-rgb, 255 255 255) / <alpha-value>)',
          'accent-deep': 'rgb(var(--nexdev-accent-rgb, 255 255 255) / <alpha-value>)',
          'accent-dim': '#25262b',
          'accent-glow': '#373a40',
          danger: '#f87171',
          'danger-dim': '#2b1d1f',
          'danger-glow': '#6e3a3e',
          success: '#4ade80',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        nexdev: '8px',
        'nexdev-lg': '12px',
        'nexdev-sm': '6px',
      },
      boxShadow: {
        panel: '0 20px 60px rgba(0,0,0,0.65)',
        modal: '0 20px 60px rgba(0,0,0,0.65)',
        card: '0 1px 3px rgba(0,0,0,0.35)',
        'card-hover': '0 14px 30px -16px rgba(0,0,0,0.70)',
      },
      backgroundImage: {
        // Solid tokens kept under their legacy names so existing markup
        // resolves to flat Mantine surfaces instead of gradients.
        'gradient-panel': 'linear-gradient(180deg, #1a1b1e, #1a1b1e)',
        'gradient-accent': 'linear-gradient(180deg, rgb(var(--nexdev-accent-rgb,255 255 255)), rgb(var(--nexdev-accent-rgb,255 255 255)))',
        'gradient-active': 'linear-gradient(180deg, #2c2e33, #2c2e33)',
        'gradient-card-hover': 'linear-gradient(180deg, #2c2e33, #2c2e33)',
      },
      keyframes: {
        'fade-in':  { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'scale-in': { from: { opacity: '0', transform: 'scale(0.97)' }, to: { opacity: '1', transform: 'scale(1)' } },
        'float':    { '0%, 100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-4px)' } },
      },
      animation: {
        'fade-in':  'fade-in 0.12s ease-out',
        'slide-up': 'slide-up 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
        'scale-in': 'scale-in 0.15s cubic-bezier(0.16, 1, 0.3, 1)',
        'float':    'float 3s ease-in-out infinite',
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};
