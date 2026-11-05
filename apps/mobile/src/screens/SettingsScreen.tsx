import React from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronRight } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { useStore } from '../store/useStore';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { PrimaryButton } from '../components/PrimaryButton';
import { SkeletonRow } from '../components/Skeleton';
import { clearPin, isPinSet } from '../lib/pin';
import { useToast } from '../components/Toast';

export function SettingsScreen() {
  const recoverySetUp = useStore((s) => s.recoveryPhraseSetUp);
  const orgs = useStore((s) => s.organisations);
  const loadingOrgs = useStore((s) => s.loadingOrgs);
  const refreshOrgs = useStore((s) => s.refreshOrgs);
  const captureLocation = useStore((s) => s.captureLocationEnabled);
  const stealth = useStore((s) => s.stealthModeEnabled);
  const toggleLocation = useStore((s) => s.toggleLocation);
  const toggleStealth = useStore((s) => s.toggleStealth);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useToast();
  const [pinSet, setPinSet] = React.useState(false);

  useFocusEffect(
    React.useCallback(() => {
      refreshOrgs();
      isPinSet().then(setPinSet);
    }, [refreshOrgs])
  );

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 48 }}>
        <Text className="font-sans-semibold text-[24px] text-paper px-5 pt-2 pb-4">
          Settings
        </Text>

        <SectionLabel>RECOVERY</SectionLabel>
        <View className="bg-steel mx-5 p-4 rounded-card">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="font-sans-medium text-[14px] text-paper">Recovery phrase</Text>
            <View
              className="px-2 py-[3px] rounded-[3px]"
              style={{
                backgroundColor: recoverySetUp
                  ? 'rgba(124, 255, 178, 0.12)'
                  : 'rgba(255, 107, 107, 0.12)',
              }}
            >
              <Text
                className="font-sans-medium text-[10px]"
                style={{
                  color: recoverySetUp ? tokens.color.saved : tokens.color.error,
                  letterSpacing: 0.4,
                }}
              >
                {recoverySetUp ? 'Set up' : 'Not set up'}
              </Text>
            </View>
          </View>
          <Text className="font-sans text-[12px] text-paper-dim leading-[18px]">
            12 words. Write them down. Without them you cannot recover your recordings on a new
            phone.
          </Text>
        </View>
        <PrimaryButton
          label={recoverySetUp ? 'View recovery phrase' : 'Set up recovery phrase'}
          variant="secondary"
          onPress={() => nav.navigate('RecoveryPhrase')}
          className="mx-5 mt-3"
        />
        <Pressable
          onPress={() => nav.navigate('RestoreRecovery')}
          className="flex-row items-center bg-steel mx-5 mt-2 p-3.5 rounded-card"
        >
          <View className="flex-1">
            <Text className="font-sans text-[14px] text-paper">Restore from recovery phrase</Text>
            <Text className="font-sans text-[11px] text-paper-dim mt-0.5">
              Replace this device's identity with one from a 12-word backup.
            </Text>
          </View>
          <ChevronRight size={18} color={tokens.color.paperDim} strokeWidth={1.5} />
        </Pressable>
        <Pressable
          onPress={() => nav.navigate('ExportKeys')}
          className="flex-row items-center bg-steel mx-5 mt-2 p-3.5 rounded-card"
        >
          <View className="flex-1">
            <Text className="font-sans text-[14px] text-paper">Export keys</Text>
            <Text className="font-sans text-[11px] text-paper-dim mt-0.5">
              View your npub and nsec in Nostr format.
            </Text>
          </View>
          <ChevronRight size={18} color={tokens.color.paperDim} strokeWidth={1.5} />
        </Pressable>

        <SectionLabel className="mt-8">ORGANISATIONS</SectionLabel>
        {loadingOrgs && orgs.length === 0 ? (
          <View className="mx-5">
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : null}
        {orgs.map((o) => {
          const lightBg = o.avatarColor === '#FFD700';
          return (
            <Pressable
              key={o.id}
              onPress={() => nav.navigate('OrganisationDetail', { orgId: o.id })}
              className="flex-row items-center bg-steel mx-5 mb-1 p-3.5 rounded-card"
            >
              <View
                className={`w-6 h-6 rounded-[3px] items-center justify-center mr-3 ${
                  !lightBg ? 'border border-steel-edge' : ''
                }`}
                style={{ backgroundColor: o.avatarColor }}
              >
                <Text
                  className="font-sans-semibold"
                  style={{
                    color: lightBg ? tokens.color.ink : tokens.color.paper,
                    fontSize: o.initial.length > 1 ? 11 : 13,
                  }}
                >
                  {o.initial}
                </Text>
              </View>
              <Text className="flex-1 font-sans text-[14px] text-paper">{o.name}</Text>
              <ChevronRight size={18} color={tokens.color.paperDim} strokeWidth={1.5} />
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => nav.navigate('ScanCode')}
          className="flex-row items-center mx-5 mb-1 p-3.5 rounded-card border border-dashed border-steel-edge"
        >
          <Text className="flex-1 font-sans text-[13px] text-paper-dim">
            + Scan code to add organisation
          </Text>
        </Pressable>

        <SectionLabel className="mt-8">PRIVACY</SectionLabel>
        <Pressable
          onPress={() => nav.navigate('PinSetup')}
          className="flex-row items-center bg-steel mx-5 mb-1 p-3.5 rounded-card"
        >
          <View className="flex-1">
            <Text className="font-sans text-[14px] text-paper">
              {pinSet ? 'Change PIN' : 'Set up PIN lock'}
            </Text>
            <Text className="font-sans text-[11px] text-paper-dim mt-0.5">
              {pinSet
                ? 'Required every time the app opens.'
                : 'Require a PIN every time the app opens.'}
            </Text>
          </View>
          <ChevronRight size={18} color={tokens.color.paperDim} strokeWidth={1.5} />
        </Pressable>
        {pinSet ? (
          <Pressable
            onPress={async () => {
              await clearPin();
              setPinSet(false);
              toast.show('PIN removed');
            }}
            className="flex-row items-center bg-steel mx-5 mb-1 p-3.5 rounded-card"
          >
            <Text className="flex-1 font-sans text-[14px]" style={{ color: tokens.color.error }}>
              Remove PIN
            </Text>
          </Pressable>
        ) : null}
        <ToggleRow
          label="Capture location"
          value={captureLocation}
          onChange={toggleLocation}
        />
        <ToggleRow
          label="Stealth mode"
          subtitle="Dims the screen during recording to make the phone look off"
          value={stealth}
          onChange={toggleStealth}
        />

        <Text className="text-center text-paper-faint font-mono text-[11px] mt-10">
          Pawavox Evidence · v0.1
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

function ToggleRow({
  label,
  subtitle,
  value,
  onChange,
}: {
  label: string;
  subtitle?: string;
  value: boolean;
  onChange: () => void;
}) {
  return (
    <View className="flex-row items-center bg-steel mx-5 mb-1 p-3.5 rounded-card">
      <View className="flex-1">
        <Text className="font-sans text-[14px] text-paper">{label}</Text>
        {subtitle ? (
          <Text className="font-sans text-[11px] text-paper-dim mt-0.5">{subtitle}</Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: tokens.color.paperFaint, true: tokens.color.saved }}
        thumbColor={tokens.color.paper}
        ios_backgroundColor={tokens.color.paperFaint}
      />
    </View>
  );
}
