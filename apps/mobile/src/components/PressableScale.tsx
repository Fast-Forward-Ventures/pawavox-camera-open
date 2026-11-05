import React from 'react';
import { Pressable, PressableProps, ViewStyle, StyleProp } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { ImpactFeedbackStyle } from 'expo-haptics';
import { haptics } from '../lib/haptics';

type HapticKind = 'selection' | 'impact' | 'none';

type Props = PressableProps & {
  style?: StyleProp<ViewStyle>;
  className?: string;
  scaleTo?: number;
  haptic?: HapticKind;
};

export function PressableScale({ style, className, scaleTo = 0.97, haptic = 'selection', children, ...rest }: Props) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        {...rest}
        className={className}
        style={style}
        onPressIn={(e) => {
          if (haptic === 'impact') haptics.impact(ImpactFeedbackStyle.Medium);
          else if (haptic === 'selection') haptics.selection();
          scale.value = withTiming(scaleTo, { duration: 80, easing: Easing.out(Easing.quad) });
          rest.onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.value = withTiming(1, { duration: 80, easing: Easing.out(Easing.quad) });
          rest.onPressOut?.(e);
        }}
      >
        {children as React.ReactNode}
      </Pressable>
    </Animated.View>
  );
}
