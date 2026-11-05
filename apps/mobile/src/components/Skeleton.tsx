import React, { useEffect } from 'react';
import { View, ViewStyle, StyleProp } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  interpolate,
} from 'react-native-reanimated';
import { tokens } from '@pawavox/ui';

type Props = {
  width?: number | string;
  height?: number;
  radius?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
};

export function Skeleton({ width = '100%', height = 14, radius = 4, className, style }: Props) {
  const shimmer = useSharedValue(0);

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [shimmer]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(shimmer.value, [0, 1], [0.35, 0.7]),
  }));

  return (
    <Animated.View
      className={className}
      style={[
        {
          width: width as ViewStyle['width'],
          height,
          borderRadius: radius,
          backgroundColor: tokens.color.steelEdge,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

export function SkeletonRow({ height = 64 }: { height?: number }) {
  return (
    <View
      className="flex-row items-center bg-steel rounded-card mb-2 p-3.5"
      style={{ height }}
    >
      <Skeleton width={28} height={28} radius={6} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Skeleton width="65%" height={12} />
        <View style={{ height: 6 }} />
        <Skeleton width="42%" height={10} />
      </View>
    </View>
  );
}

export function SkeletonVaultRow() {
  return (
    <View className="flex-row bg-steel rounded-card mb-2 pr-3.5 overflow-hidden">
      <View
        className="w-[60px] items-center justify-center"
        style={{ backgroundColor: '#2A2A2A', height: 78 }}
      >
        <Skeleton width={24} height={24} radius={6} />
      </View>
      <View className="flex-1 py-3 pl-3.5 pr-3">
        <Skeleton width="55%" height={12} />
        <View style={{ height: 8 }} />
        <Skeleton width="78%" height={10} />
        <View style={{ height: 8 }} />
        <Skeleton width="40%" height={9} />
      </View>
      <View className="self-center">
        <Skeleton width={36} height={10} />
      </View>
    </View>
  );
}

export function SkeletonTile({ height = 220 }: { height?: number }) {
  return (
    <View
      className="mx-5 rounded-card overflow-hidden items-center justify-center"
      style={{ height, backgroundColor: '#1A1A1A' }}
    >
      <Skeleton width="60%" height={10} />
      <View style={{ height: 8 }} />
      <Skeleton width="40%" height={10} />
    </View>
  );
}
