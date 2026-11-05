import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';
import { api } from '../lib/api';
import { err, log } from '../lib/log';
import { PlaybackWaveform } from './PlaybackWaveform';

type Props = {
  uri: string | undefined;
  type: 'video' | 'audio' | 'photo';
  recordingId?: string;
};

function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function Placeholder({ label }: { label: string }) {
  return (
    <View
      className="h-[220px] mx-5 rounded-card items-center justify-center"
      style={{ backgroundColor: '#1A1A1A' }}
    >
      <Text className="font-sans text-[12px] text-paper-dim text-center px-6">{label}</Text>
    </View>
  );
}

function LoadingTile() {
  return (
    <View
      className="h-[220px] mx-5 rounded-card items-center justify-center"
      style={{ backgroundColor: '#1A1A1A' }}
    >
      <ActivityIndicator color={tokens.color.paperDim} />
      <Text className="font-sans text-[11px] text-paper-dim mt-3">Fetching from cloud…</Text>
    </View>
  );
}

export function MediaPreview({ uri, type, recordingId }: Props) {
  const [resolvedUri, setResolvedUri] = useState<string | null>(uri ?? null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    if (uri) {
      setResolvedUri(uri);
      setFetchError(null);
      return;
    }
    if (!recordingId) {
      setResolvedUri(null);
      return;
    }
    let cancelled = false;
    setResolvedUri(null);
    setFetchError(null);
    log('media', `fetching presigned read URL for ${recordingId}…`);
    api<{ url: string }>(`/v1/recordings/${recordingId}/media`)
      .then((res) => {
        if (cancelled) return;
        setResolvedUri(res.url);
      })
      .catch((e: Error) => {
        if (cancelled) return;
        err('media', 'failed to resolve cloud URL', e);
        setFetchError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [uri, recordingId]);

  if (fetchError) {
    return <Placeholder label="Media not available. The cloud copy may not exist yet." />;
  }
  if (!resolvedUri) {
    if (recordingId && !uri) return <LoadingTile />;
    return <Placeholder label="Media not available on this device." />;
  }
  if (type === 'video') return <VideoPreview uri={resolvedUri} />;
  if (type === 'audio') return <AudioPreview uri={resolvedUri} />;
  return <PhotoPreview uri={resolvedUri} />;
}

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.muted = false;
  });

  return (
    <View
      className="h-[260px] mx-5 rounded-card overflow-hidden"
      style={{ backgroundColor: '#000' }}
    >
      <VideoView
        player={player}
        style={{ flex: 1 }}
        contentFit="contain"
        nativeControls
      />
    </View>
  );
}

function PhotoPreview({ uri }: { uri: string }) {
  return (
    <View className="h-[260px] mx-5 rounded-card overflow-hidden" style={{ backgroundColor: '#000' }}>
      <Image source={{ uri }} resizeMode="contain" style={{ flex: 1, width: '100%' }} />
    </View>
  );
}

function AudioPreview({ uri }: { uri: string }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    return () => {
      try {
        player.remove();
      } catch {}
    };
  }, [player]);

  useEffect(() => {
    log(
      'audio',
      `loaded=${status.isLoaded} playing=${status.playing} pos=${(status.currentTime ?? 0).toFixed(2)} dur=${(status.duration ?? 0).toFixed(2)} err=${status.reasonForWaitingToPlay ?? '—'}`
    );
  }, [status.isLoaded, status.playing, status.duration, status.reasonForWaitingToPlay]);

  const position = status.currentTime ?? 0;
  const duration = status.duration ?? 0;
  const progress = duration > 0 ? Math.min(1, position / duration) : 0;
  const playing = status.playing;
  const loaded = status.isLoaded;

  const toggle = () => {
    if (playing) player.pause();
    else {
      if (duration > 0 && position >= duration - 0.05) {
        player.seekTo(0);
      }
      player.play();
    }
  };

  const handleSeek = (frac: number) => {
    if (duration <= 0) return;
    const target = Math.max(0, Math.min(duration, frac * duration));
    player.seekTo(target);
  };

  return (
    <View
      className="h-[260px] mx-5 rounded-card px-5 pt-6 pb-5 items-center justify-center"
      style={{ backgroundColor: '#1A1A1A' }}
    >
      <Pressable
        onPress={toggle}
        disabled={!loaded}
        style={{ opacity: loaded ? 1 : 0.45 }}
        className="w-14 h-14 rounded-full bg-paper items-center justify-center mb-5"
      >
        {!loaded ? (
          <ActivityIndicator color={tokens.color.ink} />
        ) : playing ? (
          <Pause size={22} color={tokens.color.ink} fill={tokens.color.ink} strokeWidth={1.5} />
        ) : (
          <Play size={22} color={tokens.color.ink} fill={tokens.color.ink} strokeWidth={1.5} />
        )}
      </Pressable>

      <View className="self-stretch">
        <PlaybackWaveform
          progress={progress}
          seed={uri}
          onSeek={handleSeek}
          height={64}
        />
      </View>
      <View className="flex-row justify-between self-stretch mt-1">
        <Text className="font-mono text-[11px] text-paper-dim">{fmtTime(position)}</Text>
        <Text className="font-mono text-[11px] text-paper-dim">{fmtTime(duration)}</Text>
      </View>
    </View>
  );
}
