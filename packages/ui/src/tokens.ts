export const tokens = {
  color: {
    inkDeep: '#000000',
    ink: '#0A0A0A',
    steel: '#1F1F1F',
    steelEdge: '#2E2E2E',
    paper: '#FAFAFA',
    paperDim: '#A8A8A8',
    paperFaint: '#3A3A3A',
    record: '#E63946',
    saved: '#7CFFB2',
    saving: '#FFD166',
    error: '#FF6B6B',
  },
  radius: {
    brand: 0,
    card: 2,
    control: 8,
    record: 9999,
  },
  space: [0, 4, 8, 12, 16, 24, 32, 48, 64] as const,
  font: {
    sans: 'Geist',
    sansMedium: 'Geist-Medium',
    sansSemiBold: 'Geist-SemiBold',
    mono: 'JetBrainsMono',
    monoBold: 'JetBrainsMono-Bold',
  },
  motion: {
    tap: { duration: 80 },
    crossfade: { duration: 180 },
    saveConfirm: { duration: 240, easing: [0.34, 1.2, 0.64, 1] as const },
    sheet: { duration: 320, easing: [0.2, 0, 0, 1] as const },
    pulse: { duration: 1200 },
  },
} as const;

export type Tokens = typeof tokens;
