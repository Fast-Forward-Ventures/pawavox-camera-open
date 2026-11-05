import React, { useMemo, useState } from 'react';
import { GestureResponderEvent, Pressable, View } from 'react-native';
import { tokens } from '@pawavox/ui';

type Props = {
  progress: number;
  seed: string;
  count?: number;
  height?: number;
  onSeek?: (fraction: number) => void;
};

export function PlaybackWaveform({
  progress,
  seed,
  count = 44,
  height = 60,
  onSeek,
}: Props) {
  const [width, setWidth] = useState(0);
  const bars = useMemo(() => makeBars(seed, count), [seed, count]);

  const playedCount = Math.floor(Math.max(0, Math.min(1, progress)) * count);

  const onTap = (e: GestureResponderEvent) => {
    if (!onSeek || width === 0) return;
    const x = e.nativeEvent.locationX;
    const frac = Math.max(0, Math.min(1, x / width));
    onSeek(frac);
  };

  return (
    <Pressable
      onPress={onTap}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      hitSlop={8}
      style={{
        height,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {bars.map((v, i) => {
        const played = i < playedCount;
        return (
          <View
            key={i}
            style={{
              width: 3,
              height: Math.max(3, v * (height - 10)),
              borderRadius: 1.5,
              backgroundColor: played ? tokens.color.paper : tokens.color.paperFaint,
              opacity: played ? 1 : 0.55,
            }}
          />
        );
      })}
    </Pressable>
  );
}

function makeBars(seed: string, count: number): number[] {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) + h + seed.charCodeAt(i)) | 0;
  }

  const rand = (i: number) => {
    const x = Math.sin(h + i * 9301 + 49297) * 233280;
    return Math.abs(x - Math.floor(x));
  };

  return Array.from({ length: count }, (_, i) => {
    const noise = rand(i);
    const t = count > 1 ? i / (count - 1) : 0.5;
    const envelope = 0.45 + 0.55 * Math.sin(Math.PI * t);
    return 0.22 + noise * 0.78 * envelope;
  });
}
