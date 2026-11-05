module.exports = {
  content: [
    './App.tsx',
    './src/**/*.{ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        'ink-deep': '#000000',
        ink: '#0A0A0A',
        steel: '#1F1F1F',
        'steel-edge': '#2E2E2E',
        paper: '#FAFAFA',
        'paper-dim': '#A8A8A8',
        'paper-faint': '#3A3A3A',
        record: '#E63946',
        saved: '#7CFFB2',
        saving: '#FFD166',
        error: '#FF6B6B',
      },
      fontFamily: {
        sans: ['Geist'],
        'sans-medium': ['Geist-Medium'],
        'sans-semibold': ['Geist-SemiBold'],
        mono: ['JetBrainsMono'],
        'mono-bold': ['JetBrainsMono-Bold'],
      },
      borderRadius: {
        brand: '0px',
        card: '2px',
        control: '8px',
        record: '9999px',
      },
      letterSpacing: {
        wordmark: '6px',
        section: '1.5px',
      },
    },
  },
  plugins: [],
};
