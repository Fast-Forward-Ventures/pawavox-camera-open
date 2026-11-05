import React, { useEffect } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Search, Mic, Video as VideoIcon, Image as ImageIcon, ShieldCheck } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { useStore, type Recording } from '../store/useStore';
import { SkeletonVaultRow } from '../components/Skeleton';
import { BackupBanner } from '../components/BackupBanner';
import type { RootStackParamList } from '../navigation/RootNavigator';

const STATUS_COLOR: Record<Recording['status'], string> = {
  saved: tokens.color.saved,
  saving: tokens.color.saving,
  offline: tokens.color.paperDim,
  error: tokens.color.error,
};

function statusLabel(r: Recording) {
  if (r.status === 'saved') {
    const base = r.sharedWith ? `Saved, shared with ${r.sharedWith}` : 'Saved';
    return r.nostrEventId ? `${base} · Verified on Nostr` : base;
  }
  if (r.status === 'saving') return 'Saving…';
  if (r.status === 'offline') return 'Offline';
  return "Couldn't save";
}

export function VaultScreen() {
  const recordings = useStore((s) => s.recordings);
  const loadingRecordings = useStore((s) => s.loadingRecordings);
  const refreshRecordings = useStore((s) => s.refreshRecordings);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const showSkeletons = loadingRecordings && recordings.length === 0;

  useFocusEffect(
    React.useCallback(() => {
      refreshRecordings();
    }, [refreshRecordings])
  );

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <View className="px-5 pt-2 pb-2">
        <Text className="font-sans-semibold text-[24px] text-paper">Vault</Text>
        <Text className="font-sans text-[13px] text-paper-dim mt-1">
          {recordings.length} recordings
        </Text>
      </View>

      <View className="mx-5 mt-3 mb-4 h-10 px-3 bg-steel border border-steel-edge rounded-control flex-row items-center">
        <Search size={16} color={tokens.color.paperDim} strokeWidth={1.5} />
        <TextInput
          placeholder="Search recordings"
          placeholderTextColor={tokens.color.paperFaint}
          editable={false}
          className="flex-1 ml-2 text-paper font-sans text-[13px]"
        />
      </View>

      <BackupBanner />

      {showSkeletons ? (
        <View style={{ paddingHorizontal: 20 }}>
          <SkeletonVaultRow />
          <SkeletonVaultRow />
          <SkeletonVaultRow />
        </View>
      ) : null}

      <FlatList
        data={showSkeletons ? [] : recordings}
        keyExtractor={(r) => r.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => nav.navigate('RecordingDetail', { recording: item })}
            className="flex-row bg-steel rounded-card mb-2 pr-3.5 overflow-hidden"
          >
            <View
              className="w-[60px] items-center justify-center"
              style={{ backgroundColor: '#2A2A2A' }}
            >
              {item.type === 'audio' ? (
                <Mic size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
              ) : item.type === 'photo' ? (
                <ImageIcon size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
              ) : (
                <VideoIcon size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
              )}
            </View>
            <View className="flex-1 py-3 pl-3.5 pr-3">
              <Text
                className="font-sans-medium text-[14px] text-paper"
                numberOfLines={1}
              >
                {item.title}
              </Text>
              <Text className="font-sans text-[12px] text-paper-dim mt-0.5" numberOfLines={1}>
                {item.location}, {item.timeAgo}
              </Text>
              <View className="flex-row items-center mt-1">
                <View
                  className="w-1.5 h-1.5 rounded-full mr-1.5"
                  style={{ backgroundColor: STATUS_COLOR[item.status] }}
                />
                <Text
                  className="font-sans text-[11px]"
                  style={{ color: STATUS_COLOR[item.status] }}
                  numberOfLines={1}
                >
                  {statusLabel(item)}
                </Text>
                {item.nostrEventId ? (
                  <ShieldCheck
                    size={11}
                    color={tokens.color.saved}
                    strokeWidth={1.75}
                    style={{ marginLeft: 4 }}
                  />
                ) : null}
              </View>
            </View>
            <Text className="self-center font-mono text-[11px] text-paper-faint">
              {item.duration}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
