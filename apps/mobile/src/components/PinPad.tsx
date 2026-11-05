import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Delete } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

type Props = {
  onDigit: (d: string) => void;
  onBackspace: () => void;
  disabled?: boolean;
};

const KEYS: Array<string | 'back' | 'spacer'> = [
  '1', '2', '3',
  '4', '5', '6',
  '7', '8', '9',
  'spacer', '0', 'back',
];

export function PinPad({ onDigit, onBackspace, disabled }: Props) {
  return (
    <View className="flex-row flex-wrap justify-center" style={{ maxWidth: 300 }}>
      {KEYS.map((k, i) => {
        if (k === 'spacer') return <View key={i} className="w-20 h-20 m-1" />;
        if (k === 'back') {
          return (
            <Pressable
              key={i}
              disabled={disabled}
              onPress={onBackspace}
              className="w-20 h-20 m-1 items-center justify-center"
              style={{ opacity: disabled ? 0.4 : 1 }}
            >
              <Delete size={22} color={tokens.color.paperDim} strokeWidth={1.5} />
            </Pressable>
          );
        }
        return (
          <Pressable
            key={i}
            disabled={disabled}
            onPress={() => onDigit(k)}
            className="w-20 h-20 m-1 rounded-full items-center justify-center bg-steel border border-steel-edge"
            style={({ pressed }) => ({
              opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
            })}
          >
            <Text className="font-mono text-[24px] text-paper">{k}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PinDots({ length, max }: { length: number; max: number }) {
  return (
    <View className="flex-row items-center justify-center mb-8">
      {Array.from({ length: max }, (_, i) => (
        <View
          key={i}
          className="mx-1.5 rounded-full"
          style={{
            width: 12,
            height: 12,
            backgroundColor: i < length ? tokens.color.paper : 'transparent',
            borderWidth: 1,
            borderColor: tokens.color.paperFaint,
          }}
        />
      ))}
    </View>
  );
}
