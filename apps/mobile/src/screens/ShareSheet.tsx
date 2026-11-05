import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { QrCode } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { BottomSheet } from '../components/BottomSheet';
import { useStore } from '../store/useStore';
import type { RootStackParamList } from '../navigation/RootNavigator';

type Props = {
  visible: boolean;
  onClose: () => void;
  recordingTitle: string;
  recordingId?: string | null;
  onShared: (orgName: string) => void;
  onError?: (message: string) => void;
};

export function ShareSheet({ visible, onClose, recordingTitle, recordingId, onShared, onError }: Props) {
  const orgs = useStore((s) => s.organisations);
  const share = useStore((s) => s.shareRecording);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const tapOrg = async (org: typeof orgs[number]) => {
    if (submittingId) return;
    if (!recordingId) {
      onShared(org.name);
      return;
    }
    setSubmittingId(org.id);
    const result = await share(recordingId, [org.id]);
    setSubmittingId(null);
    if (result.ok) onShared(org.name);
    else onError?.(result.error ?? 'Share failed');
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} heightFraction={0.7}>
      <Text className="font-sans-semibold text-[20px] text-paper mt-1">Share with</Text>
      <Text className="font-sans text-[13px] text-paper-dim mt-1 mb-6">{recordingTitle}</Text>

      <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim mb-2">
        YOUR ORGANISATIONS
      </Text>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 8 }}
        style={{ maxHeight: 320 }}
      >
        {orgs.length === 0 ? (
          <View className="bg-ink rounded-card p-4 mb-2">
            <Text className="font-sans text-[13px] text-paper-dim text-center">
              You haven't joined any organisations yet. Scan a code below.
            </Text>
          </View>
        ) : (
          orgs.map((o) => {
            const lightBg = o.avatarColor === '#FFD700';
            const submitting = submittingId === o.id;
            return (
              <Pressable
                key={o.id}
                onPress={() => tapOrg(o)}
                disabled={!!submittingId}
                className="flex-row items-center bg-ink rounded-card py-3 px-3 mb-2"
                style={{ opacity: submittingId && !submitting ? 0.45 : 1 }}
              >
                <View
                  className={`w-11 h-11 rounded items-center justify-center mr-3 ${
                    !lightBg ? 'border border-steel-edge' : ''
                  }`}
                  style={{ backgroundColor: o.avatarColor }}
                >
                  <Text
                    className="font-sans-semibold"
                    style={{
                      color: lightBg ? tokens.color.ink : tokens.color.paper,
                      fontSize: o.initial.length > 1 ? 13 : 18,
                    }}
                  >
                    {o.initial}
                  </Text>
                </View>
                <View className="flex-1">
                  <Text className="font-sans-medium text-[14px] text-paper">{o.name}</Text>
                  <Text className="font-sans text-[12px] text-paper-dim mt-0.5">{o.subtitle}</Text>
                </View>
                {submitting ? (
                  <ActivityIndicator color={tokens.color.paperDim} size="small" />
                ) : null}
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <View className="h-px bg-steel-edge my-4" />

      <Pressable
        className="flex-row items-center bg-ink border border-steel-edge rounded-control p-3.5"
        onPress={() => {
          onClose();
          nav.navigate('ScanCode');
        }}
      >
        <QrCode size={22} color={tokens.color.paper} strokeWidth={1.5} />
        <View className="ml-3.5 flex-1">
          <Text className="font-sans-medium text-[14px] text-paper">
            Scan code for new organisation
          </Text>
          <Text className="font-sans text-[12px] text-paper-dim mt-0.5">
            Get a QR from any Pawavox dashboard
          </Text>
        </View>
      </Pressable>
    </BottomSheet>
  );
}
