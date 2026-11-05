import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';

type ToastCtx = {
  show: (message: string) => void;
};

const ToastContext = createContext<ToastCtx>({ show: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const opacity = useSharedValue(0);
  const translate = useSharedValue(20);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((m: string) => {
    setMessage(m);
    opacity.value = withTiming(1, { duration: 180 });
    translate.value = withTiming(0, { duration: 320, easing: Easing.bezier(0.2, 0, 0, 1) });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      opacity.value = withTiming(0, { duration: 180 });
      translate.value = withTiming(20, { duration: 240, easing: Easing.in(Easing.quad) });
      setTimeout(() => setMessage(null), 240);
    }, 2400);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translate.value }],
  }));

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {message ? (
        <Animated.View
          pointerEvents="none"
          className="absolute left-0 right-0 bottom-28 items-center"
          style={animatedStyle}
        >
          <View className="bg-steel border border-steel-edge rounded-control px-[18px] py-3 max-w-[86%]">
            <Text className="text-paper font-sans-medium text-[13px]">{message}</Text>
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
