import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { Logo } from '../components/Logo';

export function AboutScreen() {
  const nav = useNavigation();

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3">
        <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
        <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
      </Pressable>

      <View className="flex-1 items-center justify-center px-8">
        <Logo size={108} tone="dark" />
        <Text className="font-sans-semibold text-[28px] text-paper tracking-wordmark mt-6">
          PAWAVOX
        </Text>
        <View className="w-[60px] h-px bg-paper my-1.5" />
        <Text className="font-sans-semibold text-[28px] text-paper tracking-wordmark">
          EVIDENCE
        </Text>
        <Text className="font-sans text-[14px] text-paper-dim text-center mt-8 leading-[22px] max-w-[300px]">
          Pawavox Evidence — the instrument you reach for when the recording has to survive you.
        </Text>
        <Text className="font-mono text-[11px] text-paper-faint mt-8">
          v0.1 · UI/UX validation
        </Text>
      </View>
    </SafeAreaView>
  );
}
