import React, { useEffect } from 'react';
import { Text } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import { tokens } from '@pawavox/ui';
import type { RecordingStatus } from '../store/useStore';

type Props = {
  status: RecordingStatus | 'idle';
};

const META: Record<RecordingStatus | 'idle', { label: string; dot: string }> = {
  idle: { label: 'Ready', dot: tokens.color.paperDim },
  saving: { label: 'Saving', dot: tokens.color.saving },
  saved: { label: 'Saved', dot: tokens.color.saved },
  offline: { label: 'Offline', dot: tokens.color.paperDim },
  error: { label: "Couldn't save", dot: tokens.color.error },
};

export function StatusPill({ status }: Props) {
  const meta = META[status];
  const scale = useSharedValue(1);
  const dotPulse = useSharedValue(1);

  useEffect(() => {
    if (status === 'saved') {
      scale.value = withSequence(
        withTiming(1.04, { duration: 120, easing: Easing.out(Easing.quad) }),
        withTiming(1.0, { duration: 120, easing: Easing.bezier(0.34, 1.2, 0.64, 1) })
      );
    }
  }, [status]);

  useEffect(() => {
    if (status === 'saving') {
      dotPulse.value = withRepeat(
        withTiming(0.4, { duration: 800, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    } else {
      dotPulse.value = withTiming(1, { duration: 180 });
    }
  }, [status]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const dotStyle = useAnimatedStyle(() => ({ opacity: dotPulse.value }));

  return (
    <Animated.View
      className="flex-row items-center px-3 py-1.5 rounded-[13px] bg-steel border border-steel-edge"
      style={pillStyle}
    >
      <Animated.View
        className="w-2 h-2 rounded-full mr-2"
        style={[{ backgroundColor: meta.dot }, dotStyle]}
      />
      <Text className="text-paper font-sans-medium text-xs">{meta.label}</Text>
    </Animated.View>
  );
}
