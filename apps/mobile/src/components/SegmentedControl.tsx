import React, { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { tokens } from '@pawavox/ui';

type Option = { value: string; label: string };

type Props = {
  options: Option[];
  value: string;
  onChange: (v: string) => void;
};

export function SegmentedControl({ options, value, onChange }: Props) {
  const [width, setWidth] = useState(0);
  const indicatorX = useSharedValue(0);
  const indicatorW = useSharedValue(0);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const mountedRef = useRef(false);

  useEffect(() => {
    if (width === 0) return;
    const segW = (width - 6) / options.length;
    const targetX = 3 + segW * idx;
    if (!mountedRef.current) {
      indicatorX.value = targetX;
      indicatorW.value = segW;
      mountedRef.current = true;
      return;
    }
    indicatorX.value = withTiming(targetX, {
      duration: 220,
      easing: Easing.bezier(0.2, 0, 0, 1),
    });
    indicatorW.value = withTiming(segW, { duration: 220 });
  }, [idx, width, options.length]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    width: indicatorW.value,
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
  };

  return (
    <View
      onLayout={onLayout}
      className="flex-row bg-steel border border-steel-edge rounded-control p-[3px]"
      style={{ height: 40 }}
    >
      {width > 0 ? (
        <Animated.View
          pointerEvents="none"
          className="absolute rounded-md bg-ink border border-paper-faint/60"
          style={[{ top: 3, bottom: 3 }, indicatorStyle]}
        />
      ) : null}
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            className="flex-1 items-center justify-center"
          >
            <Text
              className={`text-[13px] ${
                selected ? 'font-sans-medium text-paper' : 'font-sans text-paper-dim'
              }`}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
