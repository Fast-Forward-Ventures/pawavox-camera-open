import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { AlertTriangle, ChevronLeft, Copy, Eye, EyeOff } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { loadIdentity, type Identity } from '../lib/identity';
import { useToast } from '../components/Toast';
import { PinPrompt } from '../components/PinPrompt';
import { isPinSet } from '../lib/pin';

export function ExportKeysScreen() {
  const nav = useNavigation();
  const toast = useToast();
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [nsecRevealed, setNsecRevealed] = useState(false);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = await loadIdentity();
      if (!cancelled) setIdentity(id);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const copy = async (value: string, label: string, autoClear = false) => {
    await Clipboard.setStringAsync(value);
    toast.show(autoClear ? `${label} copied. Cleared in 30s.` : `${label} copied.`);
    if (autoClear) {
      setTimeout(async () => {
        await Clipboard.setStringAsync('');
      }, 30000);
    }
  };

  if (!identity) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-ink items-center justify-center">
        <ActivityIndicator color={tokens.color.paper} />
      </SafeAreaView>
    );
  }

  if (pinPromptOpen) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-ink">
        <Pressable
          onPress={() => setPinPromptOpen(false)}
          className="flex-row items-center px-4 py-3"
        >
          <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
          <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
        </Pressable>
        <PinPrompt
          title="Enter PIN to reveal private key"
          subtitle="Anyone with your nsec can sign as this device. The reveal stays unlocked only while this screen is open."
          onSuccess={() => {
            setPinPromptOpen(false);
            setNsecRevealed(true);
          }}
          onCancel={() => setPinPromptOpen(false)}
        />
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

        <Text className="font-sans-semibold text-[22px] text-paper px-5 mt-2">Export keys</Text>
        <Text className="font-sans text-[13px] text-paper-dim px-5 mt-2 mb-6 leading-[19px]">
          Your device identity in Nostr's standard format. Use these to verify ownership of your
          vault from any Nostr-compatible tool. Keys never leave the device.
        </Text>

        <SectionLabel>PUBLIC KEY · NPUB</SectionLabel>
        <KeyCard
          value={identity.npubBech32}
          onCopy={() => copy(identity.npubBech32, 'npub')}
          mono
        />
        <Text className="font-sans text-[11px] text-paper-faint px-5 mt-1 mb-6">
          Safe to share. Anyone can verify your published recordings using this.
        </Text>

        <SectionLabel>PRIVATE KEY · NSEC</SectionLabel>
        {nsecRevealed ? (
          <>
            <KeyCard
              value={identity.nsecBech32}
              onCopy={() => copy(identity.nsecBech32, 'nsec', true)}
              mono
              tone="danger"
            />
            <Pressable
              onPress={() => setNsecRevealed(false)}
              className="flex-row items-center justify-center mx-5 mt-2"
              hitSlop={8}
            >
              <EyeOff size={14} color={tokens.color.paperDim} strokeWidth={1.5} />
              <Text className="font-sans text-[12px] text-paper-dim ml-1.5">Hide</Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            onPress={async () => {
              const pinSet = await isPinSet();
              if (pinSet) setPinPromptOpen(true);
              else setNsecRevealed(true);
            }}
            className="flex-row items-center justify-center bg-steel border border-steel-edge rounded-control h-12 mx-5"
          >
            <Eye size={16} color={tokens.color.paper} strokeWidth={1.5} />
            <Text className="font-sans-medium text-[14px] text-paper ml-2">
              Reveal private key
            </Text>
          </Pressable>
        )}

        <View className="flex-row items-start bg-steel border border-error rounded-card p-3.5 mx-5 mt-6">
          <AlertTriangle size={18} color={tokens.color.error} strokeWidth={1.5} />
          <View className="ml-2.5 flex-1">
            <Text className="font-sans-medium text-[13px] text-paper">
              Anyone with your nsec can act as you
            </Text>
            <Text className="font-sans text-[12px] text-paper-dim mt-1 leading-[18px]">
              Never share it. Never screenshot it. If you need a backup, use your 12-word
              recovery phrase instead — it's the same identity in a safer format.
            </Text>
          </View>
        </View>

        <SectionLabel className="mt-8">PUBLIC KEY · HEX</SectionLabel>
        <KeyCard
          value={identity.npubHex}
          onCopy={() => copy(identity.npubHex, 'pubkey hex')}
          mono
          small
        />
        <Text className="font-sans text-[11px] text-paper-faint px-5 mt-1 mb-2">
          Same identity as the npub above, in hex format for direct API use.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Text
      className={`font-sans-medium text-[11px] tracking-section text-paper-dim px-5 mb-2 ${
        className ?? ''
      }`}
    >
      {children}
    </Text>
  );
}

function KeyCard({
  value,
  onCopy,
  mono,
  small,
  tone = 'default',
}: {
  value: string;
  onCopy: () => void;
  mono?: boolean;
  small?: boolean;
  tone?: 'default' | 'danger';
}) {
  return (
    <View
      className={`mx-5 rounded-card p-3.5 ${
        tone === 'danger' ? 'bg-steel border border-error' : 'bg-steel'
      }`}
    >
      <Text
        selectable
        className={`${mono ? 'font-mono' : 'font-sans'} ${
          small ? 'text-[11px]' : 'text-[12px]'
        } text-paper leading-[18px]`}
      >
        {value}
      </Text>
      <Pressable
        onPress={onCopy}
        hitSlop={6}
        className="self-start flex-row items-center mt-2"
      >
        <Copy size={14} color={tokens.color.paperDim} strokeWidth={1.5} />
        <Text className="font-sans text-[12px] text-paper-dim ml-1.5">Copy</Text>
      </Pressable>
    </View>
  );
}
