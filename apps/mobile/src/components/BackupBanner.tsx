import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ShieldAlert, ChevronRight, X } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { useStore } from '../store/useStore';
import { haptics } from '../lib/haptics';
import { PressableScale } from './PressableScale';
import type { RootStackParamList } from '../navigation/RootNavigator';

export function BackupBanner() {
  const recordings = useStore((s) => s.recordings);
  const recoverySetUp = useStore((s) => s.recoveryPhraseSetUp);
  const [dismissed, setDismissed] = useState(false);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  if (recoverySetUp || dismissed || recordings.length === 0) return null;

  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} className="mx-5 mb-4">
      <PressableScale
        onPress={() => nav.navigate('RecoveryPhrase')}
        className="flex-row items-center bg-steel rounded-control px-3 py-3"
        accessibilityRole="button"
        accessibilityLabel="Back up your recovery key"
      >
        <View
          className="w-9 h-9 rounded-control items-center justify-center mr-3"
          style={{ backgroundColor: 'rgba(255,209,102,0.12)' }}
        >
          <ShieldAlert size={18} color={tokens.color.saving} strokeWidth={1.75} />
        </View>
        <View className="flex-1 mr-2">
          <Text className="font-sans-medium text-[13px] text-paper">
            Back up your recovery key
          </Text>
          <Text className="font-sans text-[11px] text-paper-dim mt-0.5">
            Lose this phone without it and your recordings go with it.
          </Text>
        </View>
        <ChevronRight size={16} color={tokens.color.paperDim} strokeWidth={1.75} />
        <Pressable
          onPress={() => {
            haptics.selection();
            setDismissed(true);
          }}
          hitSlop={12}
          className="ml-1 w-7 h-7 items-center justify-center"
          style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}
          accessibilityLabel="Dismiss for now"
        >
          <X size={15} color={tokens.color.paperFaint} strokeWidth={1.75} />
        </Pressable>
      </PressableScale>
    </Animated.View>
  );
}
