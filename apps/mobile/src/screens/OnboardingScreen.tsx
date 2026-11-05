import React, { useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { ShieldCheck, Lock, QrCode } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { Logo } from '../components/Logo';
import { PrimaryButton } from '../components/PrimaryButton';
import { haptics } from '../lib/haptics';

const { width: SCREEN_W } = Dimensions.get('window');

type Slide = {
  key: string;
  brand?: boolean;
  icon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  title: string;
  body: string;
};

const SLIDES: Slide[] = [
  {
    key: 'record',
    brand: true,
    title: 'Record what matters',
    body: 'Capture video, photo, or audio the moment it happens. One tap to start, one tap to stop. No account, no setup.',
  },
  {
    key: 'safe',
    icon: Lock,
    title: 'Saved the instant you stop',
    body: 'Your recording never lands in the phone gallery. It streams straight to secure storage, so even if this phone is taken, smashed, or wiped, what you captured is still there.',
  },
  {
    key: 'proof',
    icon: ShieldCheck,
    title: 'Impossible to fake or deny',
    body: 'Every recording is signed and timestamped the moment it is captured. Proof you cannot fake or alter, that still holds up later in a newsroom or a court.',
  },
  {
    key: 'share',
    icon: QrCode,
    title: 'Shared only when you choose',
    body: 'Until you send a recording to an organisation, no one else knows it exists. Scan their code once to share in a single tap.',
  },
];

export function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<Slide>>(null);
  const isLast = index === SLIDES.length - 1;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
    if (next !== index) {
      haptics.selection();
      setIndex(next);
    }
  };

  const advance = () => {
    if (isLast) {
      onDone();
      return;
    }
    listRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  return (
    <SafeAreaView className="flex-1 bg-ink">
      <View className="flex-row justify-end px-5 pt-2 h-10">
        {!isLast ? (
          <Pressable
            onPress={() => {
              haptics.selection();
              onDone();
            }}
            hitSlop={12}
            className="px-2 py-1"
            style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
            accessibilityLabel="Skip intro"
          >
            <Text className="font-sans-medium text-[14px] text-paper-dim">Skip</Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        getItemLayout={(_, i) => ({ length: SCREEN_W, offset: SCREEN_W * i, index: i })}
        renderItem={({ item }) => (
          <View style={{ width: SCREEN_W }} className="flex-1 items-center justify-center px-9">
            <Animated.View
              entering={FadeInDown.duration(420).easing(Easing.out(Easing.cubic))}
              className="items-center"
            >
              <View className="items-center justify-center mb-12" style={{ height: 132 }}>
                {item.brand ? (
                  <Logo size={112} tone="dark" />
                ) : item.icon ? (
                  <View
                    className="w-28 h-28 rounded-full items-center justify-center"
                    style={{ backgroundColor: tokens.color.steel, borderWidth: 1, borderColor: tokens.color.steelEdge }}
                  >
                    <item.icon size={46} color={tokens.color.paper} strokeWidth={1.5} />
                  </View>
                ) : null}
              </View>
              <Text
                className="font-sans-semibold text-[30px] text-paper text-center"
                style={{ letterSpacing: -0.6, lineHeight: 36 }}
              >
                {item.title}
              </Text>
              <Text className="font-sans text-[15px] leading-[23px] text-paper-dim text-center mt-4 max-w-[330px]">
                {item.body}
              </Text>
            </Animated.View>
          </View>
        )}
      />

      <View className="flex-row justify-center items-center mb-8">
        {SLIDES.map((s, i) => (
          <Dot key={s.key} active={i === index} />
        ))}
      </View>

      <View className="px-6 pb-2">
        {isLast ? (
          <Animated.View entering={FadeIn.duration(240)}>
            <PrimaryButton label="Get started" onPress={onDone} />
          </Animated.View>
        ) : (
          <PrimaryButton label="Next" variant="secondary" onPress={advance} />
        )}
      </View>
    </SafeAreaView>
  );
}

function Dot({ active }: { active: boolean }) {
  const style = useAnimatedStyle(() => ({
    width: withTiming(active ? 22 : 6, { duration: 260, easing: Easing.out(Easing.cubic) }),
    opacity: withTiming(active ? 1 : 0.5, { duration: 260 }),
  }));
  return (
    <Animated.View
      className="h-1.5 rounded-full mx-1"
      style={[{ backgroundColor: active ? tokens.color.paper : tokens.color.paperFaint }, style]}
    />
  );
}
