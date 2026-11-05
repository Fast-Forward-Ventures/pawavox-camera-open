import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ChevronLeft, ExternalLink, Lock, Pencil, Send, Sparkles, Trash2 } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import type { RootStackParamList } from '../navigation/RootNavigator';
import type { Recording, RecordingShare } from '../store/useStore';
import { useStore } from '../store/useStore';
import { useToast } from '../components/Toast';
import { MediaPreview } from '../components/MediaPreview';
import { ShareSheet } from './ShareSheet';

const STATUS_COLOR: Record<Recording['status'], string> = {
  saved: tokens.color.saved,
  saving: tokens.color.saving,
  offline: tokens.color.paperDim,
  error: tokens.color.error,
};

export function RecordingDetailScreen() {
  const nav = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'RecordingDetail'>>();
  const toast = useToast();
  const renameRecording = useStore((s) => s.renameRecording);
  const deleteRecording = useStore((s) => s.deleteRecording);

  const [r, setR] = useState<Recording>(route.params.recording);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(r.title);
  const [saving, setSaving] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shares, setShares] = useState<RecordingShare[] | null>(null);
  const listRecordingShares = useStore((s) => s.listRecordingShares);
  const organisations = useStore((s) => s.organisations);

  useEffect(() => {
    let cancelled = false;
    listRecordingShares(r.id).then((s) => {
      if (!cancelled) setShares(s);
    });
    return () => {
      cancelled = true;
    };
  }, [r.id, shareOpen, listRecordingShares]);

  const storeRecording = useStore((s) => s.recordings.find((x) => x.id === r.id));
  useEffect(() => {
    if (storeRecording) setR(storeRecording);
  }, [storeRecording]);

  const savedBase = r.sharedWith ? `Saved, shared with ${r.sharedWith}` : 'Saved';
  const statusText =
    r.status === 'saved'
      ? r.nostrEventId ? `${savedBase} · Verified on Nostr` : savedBase
      : r.status === 'saving' ? 'Saving' : r.status === 'offline' ? 'Offline' : "Couldn't save";

  const analysisPending = r.type !== 'photo' && r.status === 'saved' && !r.aiAnalyzedAt;

  const commitRename = async () => {
    const trimmed = draft.trim();
    if (trimmed.length === 0 || trimmed === r.title) {
      setEditing(false);
      setDraft(r.title);
      return;
    }
    setSaving(true);
    const result = await renameRecording(r.id, trimmed);
    setSaving(false);
    if (result.ok) {
      setR({ ...r, title: trimmed });
      setEditing(false);
      toast.show('Renamed');
    } else {
      toast.show(result.error ?? 'Could not rename');
      setDraft(r.title);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete this recording?',
      'This removes the metadata and any shared org reports stop being accessible. The cloud copy of the media may still exist until it is garbage-collected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const result = await deleteRecording(r.id);
            if (result.ok) {
              toast.show('Deleted');
              nav.goBack();
            } else {
              toast.show(result.error ?? 'Could not delete');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-ink">
      <View className="flex-row items-center justify-between px-4 py-3">
        <Pressable onPress={() => nav.goBack()} className="flex-row items-center" hitSlop={8}>
          <ChevronLeft size={20} color={tokens.color.paperDim} strokeWidth={1.5} />
          <Text className="font-sans text-[14px] text-paper-dim ml-1">Back</Text>
        </Pressable>
        <Pressable onPress={confirmDelete} hitSlop={8} className="flex-row items-center">
          <Trash2 size={18} color={tokens.color.error} strokeWidth={1.5} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
      <MediaPreview uri={r.uri} type={r.type} recordingId={r.id} />

      <View className="px-5 pt-6">
        {editing ? (
          <View className="flex-row items-center">
            <TextInput
              value={draft}
              onChangeText={setDraft}
              autoFocus
              editable={!saving}
              onBlur={commitRename}
              onSubmitEditing={commitRename}
              returnKeyType="done"
              maxLength={140}
              className="flex-1 font-sans-semibold text-[22px] text-paper border-b border-steel-edge pb-1"
            />
          </View>
        ) : (
          <Pressable
            onPress={() => {
              setDraft(r.title);
              setEditing(true);
            }}
            className="flex-row items-center"
          >
            <Text className="flex-1 font-sans-semibold text-[22px] text-paper">{r.title}</Text>
            <Pencil size={16} color={tokens.color.paperDim} strokeWidth={1.5} />
          </Pressable>
        )}

        <View className="flex-row items-center mt-2 mb-6">
          <View
            className="w-2 h-2 rounded-full mr-2"
            style={{ backgroundColor: STATUS_COLOR[r.status] }}
          />
          <Text
            className="font-sans-medium text-[13px]"
            style={{ color: STATUS_COLOR[r.status] }}
          >
            {statusText}
          </Text>
        </View>

        <Row label="Where" value={r.location} />
        <Row label="When" value={r.timeAgo} />
        <Row label="Type" value={`${cap(r.type)}, ${r.sizeMB.toFixed(1)} MB`} />
        <Row label="Duration" value={r.duration} mono />

        <Pressable
          onPress={() => setShareOpen(true)}
          disabled={analysisPending}
          style={analysisPending ? { opacity: 0.55 } : undefined}
          className="flex-row items-center justify-between mt-6 bg-steel rounded-card p-3.5"
        >
          <View className="flex-1 pr-3">
            <Text className="font-sans-medium text-[13px] text-paper">
              {analysisPending
                ? 'Sharing locked'
                : shares && shares.some((s) => s.status === 'submitted')
                ? 'Share with another organisation'
                : 'Share with an organisation'}
            </Text>
            <Text className="font-sans text-[11px] text-paper-dim mt-1 leading-[16px]">
              {analysisPending
                ? 'Available once the AI analysis finishes (usually 10–30 seconds), so the org receives the complete report.'
                : shares && shares.some((s) => s.status === 'submitted')
                ? 'Add more org recipients from the sheet below.'
                : "Send a copy with the transcript and AI summary to an org you've joined."}
            </Text>
          </View>
          {analysisPending ? (
            <Lock size={18} color={tokens.color.paperDim} strokeWidth={1.5} />
          ) : (
            <Send size={18} color={tokens.color.paper} strokeWidth={1.5} />
          )}
        </Pressable>

        {shares && shares.length > 0 ? (
          <View className="mt-4">
            <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim mb-2 px-1 uppercase">
              Shared with
            </Text>
            {shares.map((s) => {
              const org = organisations.find((o) => o.id === s.orgId);
              const name = s.orgName ?? org?.name ?? `Org ${s.orgId.slice(0, 8)}…`;
              const lightBg = org?.avatarColor === '#FFD700';
              const statusColor =
                s.status === 'submitted'
                  ? tokens.color.saved
                  : s.status === 'revoked'
                  ? tokens.color.paperDim
                  : tokens.color.error;
              const statusLabel =
                s.status === 'submitted'
                  ? 'Submitted'
                  : s.status === 'revoked'
                  ? 'Revoked'
                  : 'Failed';
              return (
                <View
                  key={s.id}
                  className="flex-row items-center bg-steel rounded-card p-3 mb-1.5"
                >
                  {org ? (
                    <View
                      className={`w-7 h-7 rounded-[3px] items-center justify-center mr-3 ${
                        !lightBg ? 'border border-steel-edge' : ''
                      }`}
                      style={{ backgroundColor: org.avatarColor }}
                    >
                      <Text
                        className="font-sans-semibold text-[11px]"
                        style={{ color: lightBg ? tokens.color.ink : tokens.color.paper }}
                      >
                        {org.initial}
                      </Text>
                    </View>
                  ) : (
                    <View
                      className="w-7 h-7 rounded-[3px] items-center justify-center mr-3 border border-steel-edge"
                      style={{ backgroundColor: '#2A2A2A' }}
                    >
                      <Text className="font-mono text-[10px] text-paper-dim">?</Text>
                    </View>
                  )}
                  <View className="flex-1">
                    <Text className="font-sans-medium text-[13px] text-paper" numberOfLines={1}>
                      {name}
                    </Text>
                    <Text className="font-sans text-[11px] text-paper-dim mt-0.5">
                      {new Date(s.submittedAt).toLocaleString()}
                    </Text>
                  </View>
                  <Text
                    className="font-sans-medium text-[11px] uppercase"
                    style={{ color: statusColor, letterSpacing: 0.4 }}
                  >
                    {statusLabel}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}

        {r.nostrNjumpUrl ? (
          <Pressable
            onPress={() => Linking.openURL(r.nostrNjumpUrl!).catch(() => {})}
            className="flex-row items-center justify-between mt-6 bg-steel rounded-card p-3.5"
          >
            <View className="flex-1 pr-3">
              <Text className="font-sans-medium text-[13px] text-paper">
                Verify on Nostr
              </Text>
              <Text className="font-sans text-[11px] text-paper-dim mt-1 leading-[16px]">
                Open the published fingerprint event on njump.me to confirm it's
                signed by this device and witnessed by public relays.
              </Text>
            </View>
            <ExternalLink size={18} color={tokens.color.paperDim} strokeWidth={1.5} />
          </Pressable>
        ) : null}

        {r.nostrEventId ? (
          <Text
            selectable
            className="font-mono text-[10px] text-paper-faint mt-3 px-1"
          >
            event id: {r.nostrEventId}
          </Text>
        ) : null}

        {r.incidentSummary ? (
          <View className="mt-7 bg-steel rounded-card p-4 border border-steel-edge">
            <View className="flex-row items-center mb-2">
              <Sparkles size={14} color={tokens.color.paperDim} strokeWidth={1.5} />
              <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim uppercase ml-1.5">
                AI summary
              </Text>
              {r.incidentSeverity ? (
                <View className="ml-auto px-2 py-0.5 rounded-full bg-ink border border-steel-edge">
                  <Text className="font-mono text-[10px] text-paper-dim uppercase">
                    {r.incidentSeverity}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text selectable className="font-sans text-[13px] text-paper leading-[18px]">
              {r.incidentSummary}
            </Text>
            <View className="flex-row flex-wrap mt-3">
              {r.incidentType ? <Pill text={r.incidentType.replace(/-/g, ' ')} /> : null}
              {r.urgency ? <Pill text={`urgency: ${r.urgency}`} /> : null}
              {r.languageName ? <Pill text={r.languageName} /> : null}
              {r.emotionalTone ? <Pill text={r.emotionalTone} /> : null}
              {r.riskToReporter && r.riskToReporter !== 'low' ? (
                <Pill text={`risk: ${r.riskToReporter}`} />
              ) : null}
            </View>
            {r.keyEvents && r.keyEvents.length > 0 ? (
              <View className="mt-3">
                <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim uppercase mb-1">
                  Key events
                </Text>
                {r.keyEvents.slice(0, 6).map((ev, i) => (
                  <Text
                    key={i}
                    selectable
                    className="font-sans text-[12px] text-paper-dim leading-[17px] mt-1"
                  >
                    · {ev}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        ) : r.type === 'photo' ? null : r.status === 'saved' ? (
          <View className="mt-7 bg-steel rounded-card p-4 border border-steel-edge">
            <View className="flex-row items-center">
              <Sparkles size={14} color={tokens.color.paperDim} strokeWidth={1.5} />
              <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim uppercase ml-1.5">
                AI summary
              </Text>
            </View>
            <Text className="font-sans text-[12px] text-paper-dim mt-2 leading-[17px]">
              Transcript and summary are being generated. This usually takes 10–30 seconds.
            </Text>
          </View>
        ) : null}

        {r.transcriptOriginal ? (
          <View className="mt-4 bg-steel rounded-card p-4 border border-steel-edge">
            <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim uppercase mb-2">
              Transcript {r.languageName ? `· ${r.languageName}` : ''}
            </Text>
            <Text selectable className="font-sans text-[12px] text-paper leading-[18px]">
              {r.transcriptOriginal}
            </Text>
            {r.transcriptEnglish && r.transcriptEnglish !== r.transcriptOriginal ? (
              <>
                <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim uppercase mt-3 mb-2">
                  English translation
                </Text>
                <Text selectable className="font-sans text-[12px] text-paper-dim leading-[18px]">
                  {r.transcriptEnglish}
                </Text>
              </>
            ) : null}
          </View>
        ) : null}
      </View>
      </ScrollView>

      <ShareSheet
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        recordingTitle={r.title}
        recordingId={r.id}
        onShared={(orgName) => {
          setShareOpen(false);
          toast.show(`Shared with ${orgName}`);
          setR((prev) => ({
            ...prev,
            sharedWith: prev.sharedWith
              ? prev.sharedWith.includes(orgName)
                ? prev.sharedWith
                : `${prev.sharedWith}, ${orgName}`
              : orgName,
          }));
        }}
        onError={(msg) => toast.show(msg)}
      />
    </SafeAreaView>
  );
}

function cap(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}

function Pill({ text }: { text: string }) {
  return (
    <View className="px-2 py-0.5 rounded-full bg-ink border border-steel-edge mr-1.5 mb-1.5">
      <Text className="font-mono text-[10px] text-paper-dim">{text}</Text>
    </View>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View className="flex-row justify-between py-3 border-b border-steel-edge">
      <Text className="font-sans text-[13px] text-paper-dim">{label}</Text>
      <Text
        className={`text-[13px] text-paper ${mono ? 'font-mono' : 'font-sans-medium'}`}
      >
        {value}
      </Text>
    </View>
  );
}
