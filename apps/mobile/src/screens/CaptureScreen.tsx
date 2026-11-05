import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  FadeIn,
  FadeOut,
  runOnJS,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useIsFocused } from '@react-navigation/native';
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
} from 'expo-camera';
import {
  AudioModule,
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
} from 'expo-audio';
import { SwitchCamera } from 'lucide-react-native';
import { tokens } from '@pawavox/ui';

import { StatusPill } from '../components/StatusPill';
import { RecordButton } from '../components/RecordButton';
import { SegmentedControl } from '../components/SegmentedControl';
import { AudioWaveform } from '../components/AudioWaveform';
import { Skeleton } from '../components/Skeleton';
import { SummarySheet } from './SummarySheet';
import type { RecordingStatus } from '../store/useStore';
import { useStore } from '../store/useStore';
import { useToast } from '../components/Toast';
import { getCoarseLocation, clearLocationCache, type LocationFix } from '../lib/location';
import { err, log, warn } from '../lib/log';
import { uploadFullFile } from '../lib/upload';
import { persistMedia } from '../lib/mediaStore';

type PillState = RecordingStatus | 'idle';
type Mode = 'video' | 'photo' | 'audio';
type Facing = 'back' | 'front';

const MODE_OPTIONS = [
  { value: 'video', label: 'Video' },
  { value: 'photo', label: 'Photo' },
  { value: 'audio', label: 'Audio' },
];

const MAX_DURATION_SECONDS: Record<Mode, number> = {
  video: 30 * 60,
  audio: 60 * 60,
  photo: 0,
};

function fmt(seconds: number) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function nowLabel(): string {
  const now = new Date();
  const hh = now.getHours().toString().padStart(2, '0');
  const mm = now.getMinutes().toString().padStart(2, '0');
  return `${hh}:${mm} today`;
}

export function CaptureScreen() {
  const [mode, setMode] = useState<Mode>('video');
  const [facing, setFacing] = useState<Facing>('back');
  const [zoom, setZoom] = useState(0);
  const zoomSv = useSharedValue(0);
  const baseZoom = useSharedValue(0);
  const [recording, setRecording] = useState(false);
  const [pill, setPill] = useState<PillState>('idle');
  const [seconds, setSeconds] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [sending, setSending] = useState(false);
  const [lastDuration, setLastDuration] = useState('0:00');
  const [debugOpen, setDebugOpen] = useState(false);
  const [lastSize, setLastSize] = useState(0);
  const [lastRecordingId, setLastRecordingId] = useState<string | null>(null);
  const [locationFix, setLocationFix] = useState<LocationFix>({
    label: null,
    latitude: null,
    longitude: null,
  });

  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cameraRef = useRef<CameraView | null>(null);
  const secondsRef = useRef(0);

  const addRecording = useStore((s) => s.addRecording);
  const createServerRecording = useStore((s) => s.createServerRecording);
  const finishServerRecording = useStore((s) => s.finishServerRecording);
  const transcribeRecording = useStore((s) => s.transcribeRecording);
  const stealth = useStore((s) => s.stealthModeEnabled);
  const setStealthActive = useStore((s) => s.setStealthActive);
  const captureLocationEnabled = useStore((s) => s.captureLocationEnabled);
  const toast = useToast();

  useEffect(() => {
    setStealthActive(stealth && recording);
    return () => setStealthActive(false);
  }, [stealth, recording, setStealthActive]);

  useEffect(() => {
    if (!captureLocationEnabled) {
      setLocationFix({ label: null, latitude: null, longitude: null });
      clearLocationCache();
      return;
    }
    let cancelled = false;
    getCoarseLocation().then((fix) => {
      if (!cancelled) setLocationFix(fix);
    });
    return () => {
      cancelled = true;
    };
  }, [captureLocationEnabled]);

  const isFocused = useIsFocused();

  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [micPerm, requestMicPerm] = useMicrophonePermissions();
  const audioRecorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    numberOfChannels: 1,
    isMeteringEnabled: true,
  });
  const recorderState = useAudioRecorderState(audioRecorder, 50);

  useEffect(() => {
    const needsCam = mode !== 'audio';
    const needsMic = mode !== 'photo';
    if (needsCam && !camPerm?.granted) requestCamPerm();
    if (needsMic && !micPerm?.granted) requestMicPerm();
  }, [mode]);

  useEffect(() => {
    if (mode === 'audio' && micPerm?.granted) {
      AudioModule.setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      }).catch(() => {});
    }
  }, [mode, micPerm?.granted]);

  const dotOpacity = useSharedValue(1);
  useEffect(() => {
    if (recording) {
      dotOpacity.value = withRepeat(
        withTiming(0.5, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    } else {
      dotOpacity.value = withTiming(1, { duration: 180 });
    }
  }, [recording]);

  const dotStyle = useAnimatedStyle(() => ({ opacity: dotOpacity.value }));

  const pinch = Gesture.Pinch()
    .onStart(() => {
      baseZoom.value = zoomSv.value;
    })
    .onUpdate((e) => {
      const next = Math.min(1, Math.max(0, baseZoom.value + (e.scale - 1) * 0.4));
      zoomSv.value = next;
      runOnJS(setZoom)(next);
    });

  const resetZoom = () => {
    zoomSv.value = 0;
    baseZoom.value = 0;
    setZoom(0);
  };

  const start = async () => {
    log('capture', `start mode=${mode} facing=${facing}`);

    if (mode === 'photo') {
      setPill('saving');
      try {
        log('capture', 'taking picture…');
        const pic = await cameraRef.current?.takePictureAsync({ quality: 0.9 });
        log('capture', 'picture taken', { uri: pic?.uri });
        secondsRef.current = 0;
        await finishCapture({
          uri: pic?.uri,
          type: 'photo',
          sizeBytes: 2_400_000,
        });
      } catch (e) {
        err('capture', 'photo failed', e);
        setPill('error');
        toast.show("Couldn't take photo");
      }
      return;
    }

    setSeconds(0);
    secondsRef.current = 0;
    setLastSize(0);
    setRecording(true);
    setPill('saving');
    tickRef.current = setInterval(() => {
      setSeconds((s) => {
        const next = s + 1;
        const cap = MAX_DURATION_SECONDS[mode];
        if (cap > 0 && next >= cap) {
          toast.show('Reached max recording length');
          secondsRef.current = cap;
          stop();
          return cap;
        }
        secondsRef.current = next;
        return next;
      });
    }, 1000);

    try {
      if (mode === 'video') {
        log('capture', 'recordAsync awaiting…');
        const rec = await cameraRef.current?.recordAsync({ maxDuration: 60 * 30 });
        log('capture', 'recordAsync resolved', { uri: rec?.uri });
        await finishCapture({
          uri: rec?.uri,
          type: 'video',
          sizeBytes: undefined,
        });
      } else {
        log('capture', 'audio prepareToRecord…');
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
        log('capture', 'audio recording started');
      }
    } catch (e) {
      err('capture', 'start failed', e);
      if (tickRef.current) clearInterval(tickRef.current);
      tickRef.current = null;
      setRecording(false);
      setPill('error');
      toast.show("Couldn't start recording");
    }
  };

  const stop = async () => {
    log('capture', `stop tap, mode=${mode}, seconds=${seconds}`);
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    setRecording(false);
    setPill('saving');

    try {
      if (mode === 'video') {
        log('capture', 'calling stopRecording() on CameraView');
        cameraRef.current?.stopRecording();
      } else if (mode === 'audio') {
        log('capture', 'stopping audio recorder…');
        await audioRecorder.stop();
        log('capture', 'audio stopped', { uri: audioRecorder.uri });
        await finishCapture({
          uri: audioRecorder.uri ?? undefined,
          type: 'audio',
          sizeBytes: undefined,
        });
      }
    } catch (e) {
      err('capture', 'stop failed', e);
      setPill('error');
      toast.show("Couldn't save");
    }
  };

  const finishCapture = async ({
    uri,
    type,
    sizeBytes,
  }: {
    uri: string | undefined;
    type: Mode;
    sizeBytes: number | undefined;
  }) => {
    const t0 = Date.now();
    log('capture', 'finishCapture begin', { type, uri, sizeBytes });

    const total = secondsRef.current;
    const dur = fmt(total || 1);
    setLastDuration(dur);
    const sizeMB = sizeBytes
      ? +(sizeBytes / 1_000_000).toFixed(1)
      : Math.max(0.5, +(total * 0.3).toFixed(1));
    setLastSize(sizeMB);

    const capturedAt = new Date().toISOString();

    const initialCity = locationFix.label ? locationFix.label.split(',')[0] : '—';

    const localId = `r-${Date.now()}`;
    setLastRecordingId(localId);

    const durableUri = uri ? persistMedia(uri, localId, type) : undefined;

    addRecording({
      id: localId,
      title: 'Untitled recording',
      location: initialCity,
      timeAgo: 'just now',
      status: 'saving',
      duration: dur,
      durationSec: total || 1,
      type,
      sizeMB,
      uri: durableUri,
      capturedAt,
    });

    setPill('saving');
    setSending(true);
    setShowSummary(true);
    log('capture', `drawer shown in ${Date.now() - t0}ms; pipeline continues in background`);

    (async () => {
      const fix = captureLocationEnabled ? await getCoarseLocation() : locationFix;
      if (fix !== locationFix) setLocationFix(fix);
      const locationLabel = fix.label ?? undefined;
      const cityForVault = fix.label ? fix.label.split(',')[0] : '—';
      log('capture', 'location resolved', { locationLabel });

      if (cityForVault !== initialCity) {
        useStore.setState((s) => ({
          recordings: s.recordings.map((r) =>
            r.id === localId ? { ...r, location: cityForVault } : r
          ),
        }));
      }

      log('capture', 'POST /v1/recordings (create shell)…');
      const serverId = await createServerRecording({
        type,
        capturedAt,
        durationSeconds: total || 1,
        locationLabel,
      });

      if (!serverId) {
        warn('capture', 'server unreachable, recording queued for offline sync');
        useStore.setState((s) => ({
          recordings: s.recordings.map((r) =>
            r.id === localId
              ? { ...r, status: 'offline' as const, capturedAt, locationLabel: fix.label ?? null }
              : r
          ),
        }));
        setPill('offline');
        setSending(false);
        return;
      }

      log('capture', 'server created recording', { serverId });
      useStore.setState((s) => ({
        recordings: s.recordings.map((r) =>
          r.id === localId ? { ...r, id: serverId } : r
        ),
      }));
      setLastRecordingId(serverId);

      let realHash = '0'.repeat(64);
      let realSize = Math.round(sizeMB * 1_000_000);
      if (durableUri) {
        log('upload', 'starting GCS upload + sha256…');
        const upload = await uploadFullFile(serverId, durableUri, type);
        if (upload.ok) {
          realHash = upload.mediaSha256;
          realSize = upload.sizeBytes;
          log('upload', `cloud copy stored, hash=${realHash.slice(0, 12)}… size=${realSize}`);
        } else {
          warn('upload', `failed: ${upload.error} — queuing for retry`);
          useStore.getState().setRecordingUploaded(serverId, { status: 'offline', uploaded: false });
          setPill('offline');
          setSending(false);
          return;
        }
      } else {
        warn('upload', 'no local uri, skipping cloud upload');
      }

      log('nostr', 'building signed kind-1063 event + POST /finish…');
      const finishT0 = Date.now();
      try {
        await finishServerRecording(serverId, {
          mediaSha256: realHash,
          durationSeconds: total || 1,
          type,
          sizeBytes: realSize,
          capturedAt: new Date(capturedAt),
          locationLabel: fix.label,
        });
        log('nostr', `finish complete (${Date.now() - finishT0}ms)`);
        useStore.getState().setRecordingUploaded(serverId, {
          status: 'saved',
          uploaded: !!durableUri,
          sizeMB: +(realSize / 1_000_000).toFixed(1),
        });
        setPill('saved');
      } catch (e) {
        err('nostr', 'finish failed', e);
        setPill('error');
      } finally {
        setSending(false);
      }

      if (durableUri && type !== 'photo') {
        log('transcribe', 'kicking off transcribe + analyze…');
        const result = await transcribeRecording(serverId, durableUri, type);
        if (result.ok) {
          log('transcribe', `transcript received (${result.transcript?.length ?? 0} chars)`);
        } else {
          warn('transcribe', `failed: ${result.error}`);
        }
      }

      useStore.getState().refreshRecordings().catch(() => {});
      log('capture', `pipeline complete in ${Date.now() - t0}ms`);
    })().catch((e) => err('pipeline', 'unhandled', e));
  };

  const onRecordPress = () => {
    if (recording) stop();
    else start();
  };

  useEffect(() => () => {
    if (tickRef.current) clearInterval(tickRef.current);
  }, []);

  const onSummaryClose = () => {
    setShowSummary(false);
    setPill('idle');
    setSeconds(0);
    setSending(false);
  };

  const camGranted = camPerm?.granted;
  const showCameraPreview = mode !== 'audio' && camGranted;

  return (
    <View className="flex-1 bg-ink">
      <SafeAreaView edges={['top']} className="pl-6 pr-5 pt-2 pb-5">
        <View className="flex-row justify-between items-center mt-2">
          <View className="flex-row items-center">
            {recording ? (
              <Animated.View
                className="w-2.5 h-2.5 rounded-full bg-record mr-2.5"
                style={dotStyle}
              />
            ) : (
              <View className="w-2.5 h-2.5 mr-2.5" />
            )}
            <Text className="font-mono-bold text-[15px] text-paper tracking-[0.6px]">
              {fmt(seconds)}
            </Text>
          </View>
          <Pressable
            onLongPress={() => setDebugOpen((v) => !v)}
            delayLongPress={500}
            hitSlop={20}
          >
            <StatusPill status={pill} />
          </Pressable>
        </View>

        {debugOpen ? (
          <View className="mt-3 bg-steel border border-steel-edge rounded-control p-3">
            <Text className="font-sans-medium text-[11px] tracking-section text-paper-dim uppercase mb-2">
              Debug · pill state
            </Text>
            <View className="flex-row flex-wrap">
              {(['idle', 'saving', 'saved', 'offline', 'error'] as PillState[]).map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setPill(s)}
                  className="px-2.5 py-1 rounded-md bg-ink border border-steel-edge mr-1.5 mb-1"
                >
                  <Text className="font-mono text-[11px] text-paper">{s}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </SafeAreaView>

      <View className="flex-1 overflow-hidden" style={{ backgroundColor: '#1A1A1A' }}>
        {showCameraPreview ? (
          <Animated.View
            key={`cam-${facing}`}
            entering={FadeIn.duration(220)}
            exiting={FadeOut.duration(160)}
            style={{ flex: 1 }}
          >
            <GestureDetector gesture={pinch}>
              <CameraView
                ref={cameraRef}
                style={{ flex: 1 }}
                facing={facing}
                zoom={zoom}
                active={isFocused || recording}
                mode={mode === 'video' ? 'video' : 'picture'}
              />
            </GestureDetector>
            <Pressable
              onPress={() => {
                setFacing((f) => (f === 'back' ? 'front' : 'back'));
                resetZoom();
              }}
              disabled={recording}
              hitSlop={8}
              className="absolute top-3 right-3 w-10 h-10 rounded-full items-center justify-center"
              style={{
                backgroundColor: 'rgba(10,10,10,0.55)',
                opacity: recording ? 0.35 : 1,
              }}
              accessibilityLabel="Flip camera"
            >
              <SwitchCamera size={20} color={tokens.color.paper} strokeWidth={1.5} />
            </Pressable>
            {zoom > 0.01 ? (
              <Animated.View
                entering={FadeIn.duration(120)}
                exiting={FadeOut.duration(160)}
                className="absolute top-3 left-3 px-2.5 py-1 rounded-full"
                style={{ backgroundColor: 'rgba(10,10,10,0.55)' }}
              >
                <Text className="font-mono-bold text-[12px] text-paper tracking-[0.4px]">
                  {(1 + zoom * 9).toFixed(1)}×
                </Text>
              </Animated.View>
            ) : null}
          </Animated.View>
        ) : mode === 'audio' ? (
          <Animated.View
            key="audio"
            entering={FadeIn.duration(220)}
            exiting={FadeOut.duration(160)}
            className="flex-1"
          >
            <AudioWaveform
              metering={recorderState.metering ?? null}
              recording={recording}
            />
            <Text className="text-paper-dim font-sans text-[12px] text-center pb-3">
              {recording ? 'Capturing audio' : 'Audio ready'}
            </Text>
          </Animated.View>
        ) : !camPerm || camPerm.status === 'undetermined' ? (
          <Animated.View
            key="perm-loading"
            entering={FadeIn.duration(220)}
            exiting={FadeOut.duration(160)}
            className="flex-1 items-center justify-center"
          >
            <View className="self-stretch h-full px-5 justify-center">
              <View className="self-stretch h-full rounded-card overflow-hidden">
                <Skeleton width="100%" height={500} radius={12} />
              </View>
            </View>
          </Animated.View>
        ) : (
          <Animated.View
            key="perm-denied"
            entering={FadeIn.duration(220)}
            exiting={FadeOut.duration(160)}
            className="flex-1 items-center justify-center px-8"
          >
            <Text className="text-paper-dim font-sans text-[13px] text-center">
              {camPerm.canAskAgain
                ? 'Camera access needed to record video.'
                : 'Camera access is off. Enable it in Settings to record video.'}
            </Text>
          </Animated.View>
        )}
      </View>

      <SafeAreaView edges={['bottom']} className="px-5 pt-5 pb-2">
        <View className="flex-row justify-between px-1 mb-4">
          <Text className="text-paper-dim font-sans text-[13px]">
            {captureLocationEnabled
              ? locationFix.label ?? 'Locating…'
              : 'Location off'}
          </Text>
          <Text className="text-paper-dim font-sans text-[13px]">{nowLabel()}</Text>
        </View>
        <View className="mb-4">
          <SegmentedControl
            options={MODE_OPTIONS}
            value={mode}
            onChange={(v) => setMode(v as Mode)}
          />
        </View>
        <View className="items-center pt-1 pb-2">
          <RecordButton recording={recording} onPress={onRecordPress} />
        </View>
      </SafeAreaView>

      <SummarySheet
        visible={showSummary}
        sending={sending}
        onClose={onSummaryClose}
        recordingId={lastRecordingId}
        onShareError={(msg) => toast.show(msg)}
        meta={{
          duration: lastDuration,
          where: locationFix.label ?? (captureLocationEnabled ? 'Unknown' : 'Location off'),
          when: nowLabel(),
          type: mode === 'video' ? 'Video' : mode === 'photo' ? 'Photo' : 'Audio',
          sizeLabel:
            mode === 'video'
              ? `Video, ${(lastSize || 0.5).toFixed(1)} MB`
              : mode === 'audio'
              ? `Audio, ${(lastSize || 0.1).toFixed(1)} MB`
              : `Photo, ${(lastSize || 2.4).toFixed(1)} MB`,
        }}
        onShared={(orgName) => {
          toast.show(`Shared with ${orgName}`);
          setShowSummary(false);
          setPill('idle');
          setSeconds(0);
          setSending(false);
        }}
      />
    </View>
  );
}
