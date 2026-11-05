import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ChevronLeft } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { PinPad, PinDots } from '../components/PinPad';
import { setPin } from '../lib/pin';
import { useToast } from '../components/Toast';

const PIN_LENGTH = 4;

export function PinSetupScreen() {
  const nav = useNavigation();
  const toast = useToast();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [stage, setStage] = useState<'first' | 'confirm'>('first');
  const [submitting, setSubmitting] = useState(false);

  const current = stage === 'first' ? first : second;
  const setCurrent = stage === 'first' ? setFirst : setSecond;

  const onDigit = async (d: string) => {
    if (submitting || current.length >= PIN_LENGTH) return;
    const next = current + d;
    setCurrent(next);

    if (next.length !== PIN_LENGTH) return;

    if (stage === 'first') {
      setTimeout(() => setStage('confirm'), 150);
      return;
    }

    if (next !== first) {
      toast.show("PINs don't match. Try again.");
      setFirst('');
      setSecond('');
      setStage('first');
      return;
    }

    setSubmitting(true);
    try {
      await setPin(next);
      toast.show('PIN set up');
      nav.goBack();
    } catch (e) {
      toast.show((e as Error).message);
      setFirst('');
      setSecond('');
      setStage('first');
      setSubmitting(false);
    }
  };

  const onBackspace = () => {
    if (current.length === 0) return;
    setCurrent(current.slice(0, -1));
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3">
        <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
        <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
      </Pressable>

      <View className="flex-1 items-center justify-center px-8">
        <Text className="font-sans-semibold text-[22px] text-paper">
          {stage === 'first' ? 'Set a PIN' : 'Confirm PIN'}
        </Text>
        <Text className="font-sans text-[13px] text-paper-dim text-center mt-2 mb-10">
          {stage === 'first'
            ? `Pick a ${PIN_LENGTH}-digit code. You'll enter it every time the app opens.`
            : 'Enter the same PIN again to confirm.'}
        </Text>

        <PinDots length={current.length} max={PIN_LENGTH} />
        <PinPad onDigit={onDigit} onBackspace={onBackspace} disabled={submitting} />
      </View>
    </SafeAreaView>
  );
}
