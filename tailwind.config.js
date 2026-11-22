/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#05080d',
          900: '#0a1018',
          800: '#121a27',
          700: '#1a2434',
          600: '#25314a',
        },
        ice: '#7ee7ff',
        champagne: '#d9c6a5',
        coral: '#ff6b6b',
        violet: '#8b5cf6',
        magenta: '#ff2e7e',
        ink: {
          950: '#05080d',
          900: '#0a1018',
          800: '#121a27',
          700: '#1a2434',
          600: '#25314a',
        },
        volt: '#d9c6a5',
        aqua: '#7ee7ff',
        ember: '#ff6b6b',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 40px -8px rgba(217, 198, 165, 0.35)',
        'glow-violet': '0 0 40px -8px rgba(139, 92, 246, 0.45)',
        'glow-aqua': '0 0 40px -8px rgba(126, 231, 255, 0.4)',
        'glow-ember': '0 0 40px -8px rgba(255, 107, 107, 0.45)',
        panel: '0 24px 70px -40px rgba(0, 0, 0, 0.95), inset 0 1px 0 rgba(255, 255, 255, 0.035)',
      },
      backgroundImage: {
        aurora: 'linear-gradient(135deg, #7ee7ff 0%, #8b5cf6 52%, #d9c6a5 100%)',
        sunset: 'linear-gradient(120deg, #ff6b6b 0%, #ff2e7e 55%, #8b5cf6 100%)',
        ice: 'linear-gradient(120deg, #7ee7ff, #8b5cf6)',
        mint: 'linear-gradient(120deg, #d9c6a5, #eef4ff)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        spinSlow: {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
        crift: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(2%, -2%, 0) scale(1.06)' },
        },
        csheen: {
          '0%': { transform: 'translateX(-100%) skewX(-12deg)' },
          '100%': { transform: 'translateX(220%) skewX(-12deg)' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'spin-slow': 'spinSlow 12s linear infinite',
        crift: 'crift 18s ease-in-out infinite alternate',
        csheen: 'csheen 2.8s ease-in-out infinite',
        scan: 'scan 3.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
