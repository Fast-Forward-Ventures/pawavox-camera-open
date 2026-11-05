import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { BottomSheet } from '../components/BottomSheet';
import { PrimaryButton } from '../components/PrimaryButton';
import { Skeleton } from '../components/Skeleton';
import { ShareSheet } from './ShareSheet';

type Meta = {
  duration: string;
  where: string;
  when: string;
  type: string;
  sizeLabel: string;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  onShared: (orgName: string) => void;
  onShareError?: (message: string) => void;
  meta: Meta;
  recordingId?: string | null;
  sending?: boolean;
};

export function SummarySheet({ visible, onClose, onShared, onShareError, meta, recordingId, sending = false }: Props) {
  const [showShare, setShowShare] = useState(false);

  return (
    <>
      <BottomSheet visible={visible && !showShare} onClose={onClose} heightFraction={0.6}>
        <View className="flex-row items-center py-2">
          <View className={`w-3 h-3 rounded-full mr-3 ${sending ? 'bg-saving' : 'bg-saved'}`} />
          <Text className="flex-1 font-sans-medium text-[16px] text-paper">
            {sending ? 'Saving…' : 'Saved'}
          </Text>
          <Text className="font-mono text-[13px] text-paper-dim">{meta.duration}</Text>
        </View>
        <View className="h-px bg-steel-edge my-3" />
        <MetaRow label="Where" value={meta.where} loading={sending} />
        <MetaRow label="When" value={meta.when} loading={sending} />
        <MetaRow label="Type" value={meta.sizeLabel} loading={sending} />
        <View className="h-px bg-steel-edge my-3 mt-4" />

        <View className="mt-2">
          <PrimaryButton label="Done" onPress={onClose} />
          <PrimaryButton
            label={sending ? 'Saving…' : 'Share to organisation'}
            variant="secondary"
            disabled={sending}
            onPress={() => setShowShare(true)}
            className="mt-3"
          />
          <PrimaryButton
            label="View details"
            variant="ghost"
            onPress={onClose}
            className="mt-1"
          />
        </View>
      </BottomSheet>

      <ShareSheet
        visible={showShare}
        onClose={() => setShowShare(false)}
        recordingTitle="This recording"
        recordingId={recordingId ?? null}
        onShared={(orgName) => {
          setShowShare(false);
          onShared(orgName);
        }}
        onError={onShareError}
      />
    </>
  );
}

function MetaRow({ label, value, loading }: { label: string; value: string; loading?: boolean }) {
  return (
    <View className="flex-row justify-between items-center py-2">
      <Text className="font-sans text-[13px] text-paper-dim">{label}</Text>
      {loading ? (
        <Skeleton width={120} height={12} />
      ) : (
        <Text className="font-sans-medium text-[13px] text-paper">{value}</Text>
      )}
    </View>
  );
}
