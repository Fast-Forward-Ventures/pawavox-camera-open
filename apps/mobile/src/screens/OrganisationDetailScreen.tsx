import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { AlertTriangle, ChevronLeft, LogOut } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import type { RootStackParamList } from '../navigation/RootNavigator';
import { useStore } from '../store/useStore';
import { useToast } from '../components/Toast';

export function OrganisationDetailScreen() {
  const nav = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'OrganisationDetail'>>();
  const toast = useToast();

  const orgId = route.params.orgId;
  const org = useStore((s) => s.organisations.find((o) => o.id === orgId));
  const leaveOrg = useStore((s) => s.leaveOrg);
  const recordings = useStore((s) => s.recordings);

  const [leaving, setLeaving] = useState(false);

  const sharedCount = org
    ? recordings.filter((r) => r.sharedWith?.includes(org.name)).length
    : 0;

  if (!org) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-ink items-center justify-center">
        <Text className="font-sans text-[14px] text-paper-dim">Organisation not found</Text>
        <Pressable onPress={() => nav.goBack()} className="mt-4 px-4 py-2">
          <Text className="font-sans text-[13px] text-paper">Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const onLeave = () => {
    Alert.alert(
      `Leave ${org.name}?`,
      `New recordings will no longer be sent to this organisation.${
        sharedCount > 0
          ? `\n\n${sharedCount} recording${sharedCount === 1 ? '' : 's'} you already shared will stay with them.`
          : ''
      }`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            setLeaving(true);
            const result = await leaveOrg(org.id);
            setLeaving(false);
            if (result.ok) {
              toast.show(`Left ${org.name}`);
              nav.goBack();
            } else {
              toast.show(result.error ?? 'Could not leave');
            }
          },
        },
      ]
    );
  };

  const lightBg = org.avatarColor === '#FFD700';

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <Pressable onPress={() => nav.goBack()} className="flex-row items-center px-4 py-3">
          <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
          <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
        </Pressable>

        <View className="items-center px-5 mt-2 mb-8">
          <View
            className={`w-16 h-16 rounded-card items-center justify-center mb-4 ${
              !lightBg ? 'border border-steel-edge' : ''
            }`}
            style={{ backgroundColor: org.avatarColor }}
          >
            <Text
              className="font-sans-semibold"
              style={{
                color: lightBg ? tokens.color.ink : tokens.color.paper,
                fontSize: org.initial.length > 1 ? 22 : 28,
              }}
            >
              {org.initial}
            </Text>
          </View>
          <Text className="font-sans-semibold text-[22px] text-paper text-center">
            {org.name}
          </Text>
          <Text className="font-sans text-[13px] text-paper-dim text-center mt-1.5 leading-[19px]">
            {org.subtitle}
          </Text>
        </View>

        <SectionLabel>RELATIONSHIP</SectionLabel>
        <View className="bg-steel mx-5 rounded-card p-4">
          <Text className="font-sans text-[12px] text-paper-dim leading-[18px]">
            This device is a member of {org.name}. New recordings can be shared with them from the
            summary sheet after each capture, or from the recording's detail screen.
          </Text>
          {sharedCount > 0 ? (
            <Text className="font-sans text-[12px] text-paper-dim leading-[18px] mt-2">
              You've shared {sharedCount} recording{sharedCount === 1 ? '' : 's'} with them so far.
            </Text>
          ) : null}
        </View>

        <SectionLabel className="mt-8">LEAVE</SectionLabel>
        <Pressable
          onPress={onLeave}
          disabled={leaving}
          className="flex-row items-center bg-steel mx-5 rounded-card p-3.5"
          style={{ opacity: leaving ? 0.5 : 1 }}
        >
          <LogOut size={18} color={tokens.color.error} strokeWidth={1.5} />
          <Text
            className="font-sans-medium text-[14px] ml-3 flex-1"
            style={{ color: tokens.color.error }}
          >
            {leaving ? 'Leaving…' : 'Leave organisation'}
          </Text>
          {leaving ? <ActivityIndicator color={tokens.color.paperDim} /> : null}
        </Pressable>

        <View className="flex-row items-start mx-5 mt-3">
          <AlertTriangle size={14} color={tokens.color.paperDim} strokeWidth={1.5} />
          <Text className="font-sans text-[11px] text-paper-dim ml-2 flex-1 leading-[16px]">
            Leaving stops new captures from being sent to {org.name}. Recordings you've already
            shared remain with them — to revoke a specific report, contact {org.name} directly.
          </Text>
        </View>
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
