import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { tokens } from '@pawavox/ui';

import { PinPad, PinDots } from '../components/PinPad';
import { verifyPin } from '../lib/pin';
import { Logo } from '../components/Logo';

const PIN_LENGTH = 4;

type Props = {
  onUnlock: () => void;
};

export function PinLockScreen({ onUnlock }: Props) {
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const shake = useSharedValue(0);

  const triggerShake = () => {
    shake.value = withSequence(
      withTiming(-10, { duration: 60, easing: Easing.linear }),
      withTiming(10, { duration: 60, easing: Easing.linear }),
      withTiming(-6, { duration: 60, easing: Easing.linear }),
      withTiming(6, { duration: 60, easing: Easing.linear }),
      withTiming(0, { duration: 60, easing: Easing.linear })
    );
  };

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }],
  }));

  const onDigit = async (d: string) => {
    if (checking || pin.length >= PIN_LENGTH) return;
    const next = pin + d;
    setPin(next);
    if (next.length !== PIN_LENGTH) return;

    setChecking(true);
    const ok = await verifyPin(next);
    if (ok) {
      onUnlock();
    } else {
      triggerShake();
      setTimeout(() => {
        setPin('');
        setChecking(false);
      }, 350);
    }
  };

  const onBackspace = () => {
    if (pin.length === 0) return;
    setPin(pin.slice(0, -1));
  };

  return (
    <View className="flex-1 bg-ink items-center justify-center px-8">
      <View className="items-center mb-8">
        <Logo size={56} tone="dark" />
      </View>
      <Text className="font-sans-semibold text-[18px] text-paper">Enter PIN</Text>
      <Text className="font-sans text-[13px] text-paper-dim mt-2 mb-10 text-center">
        Pawavox is locked.
      </Text>

      <Animated.View style={shakeStyle}>
        <PinDots length={pin.length} max={PIN_LENGTH} />
      </Animated.View>

      <PinPad onDigit={onDigit} onBackspace={onBackspace} disabled={checking} />
    </View>
  );
}
