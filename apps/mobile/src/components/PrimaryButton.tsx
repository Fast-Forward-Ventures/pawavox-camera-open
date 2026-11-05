import React from 'react';
import { Text, ViewStyle, StyleProp } from 'react-native';
import { PressableScale } from './PressableScale';

type Variant = 'primary' | 'secondary' | 'ghost';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
};

const VARIANT_BG: Record<Variant, string> = {
  primary: 'bg-paper',
  secondary: 'bg-steel border border-steel-edge',
  ghost: 'bg-transparent',
};

const VARIANT_TEXT: Record<Variant, string> = {
  primary: 'text-ink',
  secondary: 'text-paper',
  ghost: 'text-paper-dim',
};

export function PrimaryButton({ label, onPress, variant = 'primary', disabled = false, style, className }: Props) {
  return (
    <PressableScale
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      haptic={disabled ? 'none' : variant === 'primary' ? 'impact' : 'selection'}
      className={`h-12 rounded-control items-center justify-center ${VARIANT_BG[variant]} ${className ?? ''}`}
      style={[disabled ? { opacity: 0.45 } : null, style]}
    >
      <Text className={`font-sans-medium text-[15px] ${VARIANT_TEXT[variant]}`}>{label}</Text>
    </PressableScale>
  );
}
