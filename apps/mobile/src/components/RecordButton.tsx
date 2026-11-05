import React, { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';

type Props = {
  recording: boolean;
  onPress: () => void;
};

const OUTER = 68;
const INNER_IDLE = 48;
const INNER_RECORDING = 26;

export function RecordButton({ recording, onPress }: Props) {
  const inner = useSharedValue(INNER_IDLE);
  const radius = useSharedValue(INNER_IDLE / 2);
  const tap = useSharedValue(1);

  useEffect(() => {
    inner.value = withTiming(recording ? INNER_RECORDING : INNER_IDLE, {
      duration: 200,
      easing: Easing.bezier(0.34, 1.2, 0.64, 1),
    });
    radius.value = withTiming(recording ? 6 : INNER_IDLE / 2, {
      duration: 200,
      easing: Easing.bezier(0.34, 1.2, 0.64, 1),
    });
  }, [recording]);

  const innerStyle = useAnimatedStyle(() => ({
    width: inner.value,
    height: inner.value,
    borderRadius: radius.value,
  }));
  const wrapStyle = useAnimatedStyle(() => ({
    transform: [{ scale: tap.value }],
  }));

  return (
    <Animated.View className="items-center justify-center" style={wrapStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recording ? 'Stop recording' : 'Start recording'}
        onPressIn={() => {
          tap.value = withTiming(0.94, { duration: 80, easing: Easing.out(Easing.quad) });
        }}
        onPressOut={() => {
          tap.value = withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) });
        }}
        onPress={onPress}
        className="border-2 border-paper items-center justify-center"
        style={{ width: OUTER, height: OUTER, borderRadius: OUTER / 2 }}
      >
        <Animated.View className="bg-record" style={innerStyle} />
      </Pressable>
    </Animated.View>
  );
}
