/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#05040A',
          900: '#0B0916',
          800: '#131024',
          700: '#1B1634',
          600: '#27214A',
        },
        volt: '#C6FF4A',
        aqua: '#35E0FF',
        violet: '#8B5CF6',
        ember: '#FF5E3A',
        magenta: '#FF2E7E',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 40px -8px rgba(198, 255, 74, 0.35)',
        'glow-violet': '0 0 40px -8px rgba(139, 92, 246, 0.45)',
        'glow-aqua': '0 0 40px -8px rgba(53, 224, 255, 0.4)',
        'glow-ember': '0 0 40px -8px rgba(255, 94, 58, 0.45)',
        panel: '0 24px 70px -40px rgba(0, 0, 0, 0.95), inset 0 1px 0 rgba(255, 255, 255, 0.035)',
      },
      backgroundImage: {
        aurora: 'linear-gradient(135deg, #C6FF4A 0%, #35E0FF 52%, #8B5CF6 100%)',
        sunset: 'linear-gradient(120deg, #FF5E3A 0%, #FF2E7E 55%, #8B5CF6 100%)',
        ice: 'linear-gradient(120deg, #35E0FF, #8B5CF6)',
        mint: 'linear-gradient(120deg, #C6FF4A, #22C55E)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        spinSlow: {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
        auroraShift: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
      animation: {
        shimmer: 'shimmer 2.5s linear infinite',
        float: 'float 6s ease-in-out infinite',
        'spin-slow': 'spinSlow 12s linear infinite',
        'aurora-shift': 'auroraShift 8s ease infinite',
      },
    },
  },
  plugins: [],
}
