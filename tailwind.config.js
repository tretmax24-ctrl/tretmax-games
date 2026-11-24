/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // Every utility colour resolves through design-tokens.css. The legacy
      // alias names stay in place so existing class names keep working, but
      // they no longer carry a second, conflicting palette.
      colors: {
        canvas: 'var(--canvas)',
        panel: 'var(--panel)',
        elevated: 'var(--elevated)',
        'accent-dim': 'var(--accent-dim)',
        'accent-alt': 'var(--accent-alt)',
        surface: {
          DEFAULT: 'var(--surface)',
          raised: 'var(--surface-raised)',
        },
        line: 'var(--line)',
        text: {
          DEFAULT: 'var(--text)',
          muted: 'var(--text-muted)',
          strong: 'var(--text-strong)',
        },
        muted: 'var(--muted)',
        accent: {
          DEFAULT: 'var(--accent)',
          strong: 'var(--accent-strong)',
          ink: 'var(--accent-ink)',
        },
        success: 'var(--success)',
        warning: 'var(--warning)',
        danger: 'var(--danger)',
        info: 'var(--info)',

        // Legacy aliases: preserved structure, token-backed values.
        obsidian: {
          950: 'var(--canvas)',
          900: 'var(--surface)',
          800: 'var(--elevated)',
          700: 'var(--line)',
          600: 'var(--muted)',
        },
        ink: {
          950: 'var(--canvas)',
          900: 'var(--surface)',
          800: 'var(--elevated)',
          700: 'var(--line)',
          600: 'var(--muted)',
        },
        volt: 'var(--volt)',
        aqua: 'var(--aqua)',
        ember: 'var(--ember)',
        champagne: 'var(--champagne)',
        ice: 'var(--ice)',
        violet: 'var(--violet)',
        magenta: 'var(--magenta)',
        coral: 'var(--danger)',
      },
      fontFamily: {
        display: ['var(--display)'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        ui: ['var(--font-ui)'],
      },
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1rem' }],
        sm: ['0.8125rem', { lineHeight: '1.25rem' }],
        base: ['0.875rem', { lineHeight: '1.5rem' }],
        lg: ['1rem', { lineHeight: '1.5rem' }],
        xl: ['1.25rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.75rem', { lineHeight: '2.1rem' }],
        '3xl': ['2.25rem', { lineHeight: '2.5rem' }],
        '4xl': ['2.75rem', { lineHeight: '3rem' }],
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        dialog: 'var(--shadow-dialog)',
      },
      borderRadius: {
        // Familiar Tailwind names, but the values come from the token scale.
        sm: 'var(--r2)',
        DEFAULT: 'var(--r3)',
        md: 'var(--r3)',
        lg: 'var(--r3)',
        xl: 'var(--r4)',
        '2xl': 'var(--r4)',
        '3xl': 'var(--r5)',
        // Canonical token names for call sites that need a specific step.
        r1: 'var(--r1)',
        r2: 'var(--r2)',
        r3: 'var(--r3)',
        r4: 'var(--r4)',
        r5: 'var(--r5)',
        r6: 'var(--r6)',
      },
    },
  },
  plugins: [],
}
