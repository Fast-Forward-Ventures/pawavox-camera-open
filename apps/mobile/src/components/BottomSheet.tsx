import React, { useEffect } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SCREEN_H = Dimensions.get('window').height;

type Props = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  heightFraction?: number;
};

export function BottomSheet({ visible, onClose, children, heightFraction = 0.55 }: Props) {
  const insets = useSafeAreaInsets();
  const sheetHeight = Math.round(SCREEN_H * heightFraction) + insets.bottom;
  const translate = useSharedValue(sheetHeight);
  const backdrop = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      translate.value = withTiming(0, {
        duration: 320,
        easing: Easing.bezier(0.2, 0, 0, 1),
      });
      backdrop.value = withTiming(0.7, { duration: 240 });
    } else {
      translate.value = withTiming(sheetHeight, {
        duration: 220,
        easing: Easing.in(Easing.quad),
      });
      backdrop.value = withTiming(0, { duration: 180 });
    }
  }, [visible, sheetHeight]);

  const dragStart = useSharedValue(0);

  const pan = Gesture.Pan()
    .onStart(() => {
      dragStart.value = translate.value;
    })
    .onUpdate((e) => {
      const next = dragStart.value + e.translationY;
      translate.value = Math.max(0, next);
    })
    .onEnd((e) => {
      const shouldClose = e.translationY > sheetHeight * 0.25 || e.velocityY > 800;
      if (shouldClose) {
        translate.value = withTiming(sheetHeight, {
          duration: 200,
          easing: Easing.in(Easing.quad),
        });
        backdrop.value = withTiming(0, { duration: 160 });
        runOnJS(onClose)();
      } else {
        translate.value = withTiming(0, {
          duration: 220,
          easing: Easing.bezier(0.2, 0, 0, 1),
        });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translate.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));

  const backdropTap = Gesture.Tap().onEnd(() => {
    runOnJS(onClose)();
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visible ? 'auto' : 'none'}>
      <GestureDetector gesture={backdropTap}>
        <Animated.View className="absolute inset-0 bg-ink-deep" style={backdropStyle} />
      </GestureDetector>

      <Animated.View
        className="absolute inset-x-0 bottom-0 bg-steel rounded-t-[20px] px-6"
        style={[{ height: sheetHeight, paddingBottom: Math.max(insets.bottom, 16) + 16 }, sheetStyle]}
      >
        <GestureDetector gesture={pan}>
          <View className="items-center pt-2 pb-3 mb-2">
            <View className="w-10 h-1 rounded-full bg-paper-faint" />
          </View>
        </GestureDetector>
        {children}
      </Animated.View>
    </View>
  );
}
