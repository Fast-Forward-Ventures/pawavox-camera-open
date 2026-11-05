import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AlertTriangle, ChevronLeft } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { PrimaryButton } from '../components/PrimaryButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { useToast } from '../components/Toast';
import { restoreFromMnemonic, restoreFromNsec } from '../lib/identity';
import { useStore } from '../store/useStore';
import { api } from '../lib/api';
import { err, log } from '../lib/log';

export function RestoreRecoveryScreen() {
  const nav = useNavigation();
  const toast = useToast();
  const refreshOrgs = useStore((s) => s.refreshOrgs);
  const refreshRecordings = useStore((s) => s.refreshRecordings);
  const hydrateRecoveryFlag = useStore((s) => s.hydrateRecoveryFlag);

  type Mode = 'phrase' | 'nsec';
  const [mode, setMode] = useState<Mode>('phrase');
  const [phrase, setPhrase] = useState('');
  const [nsecInput, setNsecInput] = useState('');
  const [restoring, setRestoring] = useState(false);

  const words = phrase.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const phraseValid = wordCount === 12;

  const nsecTrimmed = nsecInput.trim();
  const nsecValid =
    nsecTrimmed.toLowerCase().startsWith('nsec1') ||
    /^[0-9a-fA-F]{64}$/.test(nsecTrimmed);

  const valid = mode === 'phrase' ? phraseValid : nsecValid;

  const onPaste = (text: string) => {
    setPhrase(text.replace(/[,\n\r\t]+/g, ' ').replace(/\s+/g, ' '));
  };

  const onRestore = () => {
    if (!valid || restoring) return;

    const confirmCopy =
      mode === 'phrase'
        ? "Restoring will replace the current keypair on this phone with the one derived from these 12 words. Any recordings tied to the current identity stay on the server but will not appear in this app until you restore that identity again.\n\nMake sure you have the current phrase written down if you might want to return to it."
        : "Restoring will replace the current keypair on this phone with the one you just pasted. Future captures will be signed by this key.\n\nIf this is a key you already use publicly on Nostr (Damus, Primal, etc.), your Evidence recordings will be linkable to your other Nostr activity under the same pubkey. For witness work, a dedicated fresh key is often safer.\n\nMake sure you have the current device's recovery phrase written down if you might want to return to it.";

    Alert.alert("Replace this device's identity?", confirmCopy, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Replace',
        style: 'destructive',
        onPress: async () => {
          setRestoring(true);
          const t0 = Date.now();
          log('recovery', `restore begin mode=${mode}`);

          try {
            const identity =
              mode === 'phrase'
                ? await restoreFromMnemonic(phrase)
                : await restoreFromNsec(nsecInput);
            log('recovery', `restored npub=${identity.npubHex.slice(0, 12)}…`);

            try {
              await api('/v1/devices/register', {
                method: 'POST',
                body: { recoveryPhraseSetUp: true },
              });
              log('recovery', 'server register ok');
            } catch (e) {
              err(
                'recovery',
                'server register failed (will retry on next request)',
                e
              );
            }

            await Promise.all([
              hydrateRecoveryFlag().catch(() => {}),
              refreshOrgs().catch(() => {}),
              refreshRecordings().catch(() => {}),
            ]);

            setRestoring(false);
            toast.show('Identity restored');
            log('recovery', `restore complete in ${Date.now() - t0}ms`);
            nav.goBack();
          } catch (e) {
            setRestoring(false);
            const msg = (e as Error).message;
            err('recovery', 'restore failed', e);
            if (mode === 'phrase' && /invalid/i.test(msg)) {
              toast.show("That doesn't look like a valid Pawavox phrase");
            } else if (mode === 'nsec' && /nsec|hex|curve|32/i.test(msg)) {
              toast.show(msg);
            } else {
              toast.show(`Restore failed: ${msg}`);
            }
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3" hitSlop={8}>
        <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
        <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
      </Pressable>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text className="font-sans-semibold text-[22px] text-paper mt-2">Restore identity</Text>
          <Text className="font-sans text-[13px] text-paper-dim mt-2 mb-5 leading-[19px]">
            Rebuild a previous identity on this device — your vault, organisations, and published
            fingerprints under that pubkey will reappear.
          </Text>

          <View className="mb-5">
            <SegmentedControl
              value={mode}
              onChange={(v) => setMode(v as Mode)}
              options={[
                { value: 'phrase', label: '12 words' },
                { value: 'nsec', label: 'Paste nsec' },
              ]}
            />
          </View>

          <View className="flex-row items-start bg-steel border border-error rounded-card p-3.5 mb-5">
            <AlertTriangle size={18} color={tokens.color.error} strokeWidth={1.5} />
            <View className="ml-2.5 flex-1">
              <Text className="font-sans-medium text-[13px] text-paper">
                {mode === 'phrase'
                  ? "Restoring replaces this device's current identity"
                  : 'Importing an existing nsec links Evidence to that public identity'}
              </Text>
              <Text className="font-sans text-[12px] text-paper-dim mt-1 leading-[18px]">
                {mode === 'phrase'
                  ? "If you've recorded anything on this phone under a different identity, it stops appearing here. Save the current phrase first if you might want to switch back."
                  : "If this nsec is one you already use publicly on Nostr — Damus, Primal, Amethyst — every Evidence recording you make from here on will be signed by the same key, making your witness work linkable to your other Nostr activity. A dedicated fresh key is often safer for witness use."}
              </Text>
            </View>
          </View>

          {mode === 'phrase' ? (
            <>
              <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim mb-2 uppercase">
                12 words
              </Text>
              <TextInput
                value={phrase}
                onChangeText={onPaste}
                placeholder="word1 word2 word3 word4 word5 word6 word7 word8 word9 word10 word11 word12"
                placeholderTextColor={tokens.color.paperFaint}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                multiline
                numberOfLines={4}
                editable={!restoring}
                className="bg-steel border border-steel-edge rounded-card p-3.5 text-paper font-mono text-[13px] leading-[20px]"
                style={{ minHeight: 110, textAlignVertical: 'top' }}
              />
            </>
          ) : (
            <>
              <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim mb-2 uppercase">
                Private key
              </Text>
              <TextInput
                value={nsecInput}
                onChangeText={setNsecInput}
                placeholder="nsec1… (or 64-char hex)"
                placeholderTextColor={tokens.color.paperFaint}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                multiline
                numberOfLines={3}
                editable={!restoring}
                secureTextEntry={false}
                className="bg-steel border border-steel-edge rounded-card p-3.5 text-paper font-mono text-[12px] leading-[18px]"
                style={{ minHeight: 90, textAlignVertical: 'top' }}
              />
            </>
          )}

          <View className="flex-row items-center justify-between mt-2 mb-6">
            <Text className="font-sans text-[11px] text-paper-faint flex-1 pr-3">
              {mode === 'phrase'
                ? "Separate words with spaces. Case and punctuation don't matter."
                : 'Standard Nostr private key — bech32 (nsec1…) or 64-char hex.'}
            </Text>
            <Text
              className="font-mono text-[11px]"
              style={{
                color:
                  (mode === 'phrase' ? wordCount === 0 : nsecTrimmed.length === 0)
                    ? tokens.color.paperFaint
                    : valid
                    ? tokens.color.saved
                    : tokens.color.error,
              }}
            >
              {mode === 'phrase'
                ? `${wordCount}/12`
                : valid
                ? 'valid'
                : nsecTrimmed.length === 0
                ? '—'
                : 'invalid'}
            </Text>
          </View>

          <View style={{ opacity: !valid || restoring ? 0.4 : 1 }} pointerEvents={!valid || restoring ? 'none' : 'auto'}>
            <PrimaryButton
              label={restoring ? 'Restoring…' : 'Restore identity'}
              onPress={onRestore}
            />
          </View>
          {restoring ? (
            <View className="items-center mt-3">
              <ActivityIndicator color={tokens.color.paperDim} />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
