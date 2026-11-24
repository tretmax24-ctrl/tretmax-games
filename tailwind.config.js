/** @type {import('tailwindcss').Config} */

// Tailwind cannot derive an opacity from a bare CSS custom-property colour, so
// opacity modifiers such as `bg-canvas/85` are silently dropped. Wrapping the
// token in a function lets every `/<alpha>` utility emit a `color-mix()` value
// while plain utilities keep the solid token.
function alpha(solid) {
  return ({ opacityValue, opacityVariable }) =>
    opacityValue === undefined || opacityVariable !== undefined
      ? solid
      : `color-mix(in srgb, ${solid} calc(${opacityValue} * 100%), transparent)`
}

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      // Every utility colour resolves through design-tokens.css. The legacy
      // alias names stay in place so existing class names keep working, but
      // they no longer carry a second, conflicting palette.
      colors: {
        canvas: alpha('var(--canvas)'),
        panel: alpha('var(--panel)'),
        elevated: alpha('var(--elevated)'),
        'accent-dim': alpha('var(--accent-dim)'),
        'accent-alt': alpha('var(--accent-alt)'),
        surface: {
          DEFAULT: alpha('var(--surface)'),
          raised: alpha('var(--surface-raised)'),
        },
        line: alpha('var(--line)'),
        text: {
          DEFAULT: alpha('var(--text)'),
          muted: alpha('var(--text-muted)'),
          strong: alpha('var(--text-strong)'),
        },
        muted: alpha('var(--muted)'),
        accent: {
          DEFAULT: alpha('var(--accent)'),
          strong: alpha('var(--accent-strong)'),
          ink: alpha('var(--accent-ink)'),
        },
        success: alpha('var(--success)'),
        warning: alpha('var(--warning)'),
        danger: alpha('var(--danger)'),
        info: alpha('var(--info)'),

        // Legacy aliases: preserved structure, token-backed values.
        obsidian: {
          950: alpha('var(--canvas)'),
          900: alpha('var(--surface)'),
          800: alpha('var(--elevated)'),
          700: alpha('var(--line)'),
          600: alpha('var(--muted)'),
        },
        ink: {
          950: alpha('var(--canvas)'),
          900: alpha('var(--surface)'),
          800: alpha('var(--elevated)'),
          700: alpha('var(--line)'),
          600: alpha('var(--muted)'),
        },
        volt: alpha('var(--volt)'),
        aqua: alpha('var(--aqua)'),
        ember: alpha('var(--ember)'),
        champagne: alpha('var(--champagne)'),
        ice: alpha('var(--ice)'),
        violet: alpha('var(--violet)'),
        magenta: alpha('var(--magenta)'),
        coral: alpha('var(--danger)'),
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
