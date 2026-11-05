import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { AlertTriangle, ChevronLeft, Copy } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { PrimaryButton } from '../components/PrimaryButton';
import { PinPrompt } from '../components/PinPrompt';
import { useStore } from '../store/useStore';
import { useToast } from '../components/Toast';
import { revealMnemonic, loadIdentity } from '../lib/identity';
import { isPinSet } from '../lib/pin';
import { api, getApiBase } from '../lib/api';

export function RecoveryPhraseScreen() {
  const nav = useNavigation();
  const mark = useStore((s) => s.markRecoveryPhraseSetUp);
  const recoveryPhraseSetUp = useStore((s) => s.recoveryPhraseSetUp);
  const toast = useToast();
  const [words, setWords] = useState<string[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [gateStatus, setGateStatus] = useState<'checking' | 'needs-pin' | 'unlocked'>('checking');

  useEffect(() => {
    isPinSet().then((set) => setGateStatus(set ? 'needs-pin' : 'unlocked'));
  }, []);

  useEffect(() => {
    if (gateStatus !== 'unlocked') return;
    let cancelled = false;
    (async () => {
      const mnemonic = await revealMnemonic();
      if (!cancelled) setWords(mnemonic ? mnemonic.trim().split(/\s+/) : []);
    })();
    return () => {
      cancelled = true;
    };
  }, [gateStatus]);

  if (gateStatus === 'checking') {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-ink items-center justify-center">
        <ActivityIndicator color={tokens.color.paper} />
      </SafeAreaView>
    );
  }

  if (gateStatus === 'needs-pin') {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-ink">
        <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3">
          <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
          <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
        </Pressable>
        <PinPrompt
          title="Enter PIN to reveal recovery phrase"
          subtitle="The 12 words are equivalent to the private key. Anyone holding them can act as this device."
          onSuccess={() => setGateStatus('unlocked')}
          onCancel={() => nav.goBack()}
        />
      </SafeAreaView>
    );
  }

  const onCopy = async () => {
    if (!words || words.length === 0) return;
    await Clipboard.setStringAsync(words.join(' '));
    toast.show('Copied. Cleared in 30 seconds.');
    setTimeout(async () => {
      await Clipboard.setStringAsync('');
    }, 30000);
  };

  const onConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    console.log('[recovery] confirm tapped, base=', getApiBase());

    try {
      await mark();
      console.log('[recovery] local mark() ok');
    } catch (e) {
      console.warn('[recovery] local mark failed', e);
      toast.show(`Local save failed: ${(e as Error).message}`);
      setSubmitting(false);
      return;
    }

    const identity = await loadIdentity();
    console.log('[recovery] identity npub=', identity?.npubHex?.slice(0, 12) ?? 'NONE');
    if (!identity) {
      toast.show('No identity on device — restart the app');
      setSubmitting(false);
      return;
    }

    try {
      const result = await api<{ device: unknown }>('/v1/devices/register', {
        method: 'POST',
        body: { recoveryPhraseSetUp: true },
      });
      console.log('[recovery] api ok', result);
      toast.show('Recovery phrase confirmed on server');
      setSubmitting(false);
      nav.goBack();
    } catch (e) {
      console.error('[recovery] api failed', e);
      toast.show(`Server: ${(e as Error).message}`);
      setSubmitting(false);
    }
  };

  if (words === null) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-ink items-center justify-center">
        <ActivityIndicator color={tokens.color.paper} />
      </SafeAreaView>
    );
  }

  if (words.length === 0) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-ink">
        <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3">
          <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
          <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
        </Pressable>
        <View className="flex-1 items-center justify-center px-8">
          <Text className="text-paper font-sans-medium text-[15px] text-center">
            No recovery phrase on this device
          </Text>
          <Text className="text-paper-dim font-sans text-[13px] text-center mt-3 leading-[19px]">
            This device's identity was imported from an existing Nostr private key, not generated
            here. Pawavox only knows the 12-word phrase for keys it created itself.
          </Text>
          <Text className="text-paper-dim font-sans text-[13px] text-center mt-3 leading-[19px]">
            To back up the imported identity, save the nsec from the app or wallet you originally
            exported it from — or view the raw nsec under{' '}
            <Text className="text-paper font-sans-medium">Settings → Export keys</Text>.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3">
          <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
          <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
        </Pressable>

        <View className="flex-row items-center justify-between px-5 mt-2">
          <Text className="font-sans-semibold text-[22px] text-paper">
            Your recovery phrase
          </Text>
          <View
            className="px-2 py-1 rounded"
            style={{
              backgroundColor: recoveryPhraseSetUp
                ? 'rgba(124, 255, 178, 0.12)'
                : 'rgba(255, 107, 107, 0.12)',
            }}
          >
            <Text
              className="font-sans-medium text-[10px]"
              style={{
                color: recoveryPhraseSetUp ? tokens.color.saved : tokens.color.error,
                letterSpacing: 0.4,
              }}
            >
              {recoveryPhraseSetUp ? 'CONFIRMED' : 'NOT SET'}
            </Text>
          </View>
        </View>
        <Text className="font-sans text-[13px] text-paper-dim px-5 mt-2 mb-6 leading-[19px]">
          Write these 12 words down on paper. Anyone with them can access your recordings.
        </Text>

        <View className="flex-row flex-wrap px-5 -mx-1">
          {words.map((word, i) => (
            <View key={`${i}-${word}`} className="w-1/2 px-1 mb-2">
              <View className="bg-steel rounded-card py-3 px-3.5 flex-row items-center">
                <Text className="font-mono text-[11px] text-paper-faint mr-2.5 w-[18px]">
                  {(i + 1).toString().padStart(2, '0')}
                </Text>
                <Text className="font-mono text-[13px] text-paper">{word}</Text>
              </View>
            </View>
          ))}
        </View>

        <View className="flex-row items-start bg-steel border border-error rounded-card p-3.5 mx-5 mt-2">
          <AlertTriangle size={18} color={tokens.color.error} strokeWidth={1.5} />
          <View className="ml-2.5 flex-1">
            <Text className="font-sans-medium text-[13px] text-paper">
              Never screenshot or store digitally
            </Text>
            <Text className="font-sans text-[12px] text-paper-dim mt-1">
              Pen and paper only. Keep somewhere safe.
            </Text>
          </View>
        </View>

        <Pressable
          onPress={onCopy}
          className="flex-row items-center justify-center bg-steel border border-steel-edge rounded-control h-11 mx-5 mt-4"
        >
          <Copy size={16} color={tokens.color.paper} strokeWidth={1.5} />
          <Text className="font-sans text-[13px] text-paper ml-2">
            Copy to clipboard, briefly
          </Text>
        </Pressable>

        <PrimaryButton
          label={
            submitting
              ? 'Saving…'
              : recoveryPhraseSetUp
              ? 'Re-confirm with server'
              : "I've written it down"
          }
          onPress={onConfirm}
          className="mx-5 mt-3"
        />
      </ScrollView>
    </SafeAreaView>
  );
}
