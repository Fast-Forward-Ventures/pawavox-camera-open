import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Lock } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { PinPad, PinDots } from './PinPad';
import { isPinSet, verifyPin } from '../lib/pin';

const PIN_LENGTH = 4;

type Props = {
  title: string;
  subtitle?: string;
  onSuccess: () => void;
  onCancel?: () => void;
  requirePin?: boolean;
};

export function PinPrompt({ title, subtitle, onSuccess, onCancel, requirePin }: Props) {
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [pinConfigured, setPinConfigured] = useState<boolean | null>(null);
  const shake = useSharedValue(0);

  useEffect(() => {
    isPinSet().then(setPinConfigured);
  }, []);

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
      onSuccess();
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

  if (pinConfigured === null) {
    return <View className="flex-1 bg-ink" />;
  }

  if (!pinConfigured) {
    return (
      <View className="flex-1 bg-ink items-center justify-center px-8">
        <View
          className="w-14 h-14 rounded-full items-center justify-center mb-5"
          style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}
        >
          <Lock size={22} color={tokens.color.paperDim} strokeWidth={1.5} />
        </View>
        <Text className="font-sans-semibold text-[18px] text-paper text-center">
          No PIN configured
        </Text>
        <Text className="font-sans text-[13px] text-paper-dim mt-2 text-center leading-[19px]">
          Set a PIN in Settings to require a code before revealing sensitive keys.
        </Text>
        {requirePin ? (
          onCancel ? (
            <Pressable
              onPress={onCancel}
              className="mt-8 px-4 py-2"
              hitSlop={8}
            >
              <Text className="font-sans text-[13px] text-paper-dim">Back</Text>
            </Pressable>
          ) : null
        ) : (
          <View className="flex-row mt-8">
            {onCancel ? (
              <Pressable onPress={onCancel} className="px-4 py-2 mr-2" hitSlop={8}>
                <Text className="font-sans text-[13px] text-paper-dim">Back</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={onSuccess} className="px-4 py-2" hitSlop={8}>
              <Text className="font-sans-medium text-[13px] text-paper">Continue anyway</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-ink items-center justify-center px-8">
      <View
        className="w-14 h-14 rounded-full items-center justify-center mb-5"
        style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}
      >
        <Lock size={22} color={tokens.color.paperDim} strokeWidth={1.5} />
      </View>
      <Text className="font-sans-semibold text-[18px] text-paper text-center">{title}</Text>
      {subtitle ? (
        <Text className="font-sans text-[13px] text-paper-dim mt-2 mb-8 text-center leading-[19px]">
          {subtitle}
        </Text>
      ) : (
        <View className="mb-8" />
      )}

      <Animated.View style={shakeStyle}>
        <PinDots length={pin.length} max={PIN_LENGTH} />
      </Animated.View>

      <PinPad onDigit={onDigit} onBackspace={onBackspace} disabled={checking} />

      {onCancel ? (
        <Pressable onPress={onCancel} className="mt-6 px-4 py-2" hitSlop={8}>
          <Text className="font-sans text-[13px] text-paper-dim">Cancel</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
