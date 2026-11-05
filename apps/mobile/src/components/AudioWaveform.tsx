import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { tokens } from '@pawavox/ui';

type Props = {
  metering: number | null;
  recording: boolean;
  bars?: number;
};

const FLOOR = -60;
const CEIL = -5;

function normalize(db: number): number {
  if (!Number.isFinite(db)) return 0;
  const clipped = Math.max(FLOOR, Math.min(CEIL, db));
  return (clipped - FLOOR) / (CEIL - FLOOR);
}

export function AudioWaveform({ metering, recording, bars = 48 }: Props) {
  const [levels, setLevels] = useState<number[]>(() => Array(bars).fill(0));
  const lastDb = useRef<number | null>(null);

  useEffect(() => {
    if (recording) {
      if (metering == null) return;
      lastDb.current = metering;
      const sample = normalize(metering);
      setLevels((prev) => {
        const next = prev.slice(1);
        next.push(sample);
        return next;
      });
      return;
    }

    let step = 0;
    const decay = setInterval(() => {
      setLevels((prev) => prev.map((v) => v * 0.55));
      if (++step > 10) clearInterval(decay);
    }, 50);
    return () => clearInterval(decay);
  }, [metering, recording]);

  const colour = recording ? tokens.color.record : tokens.color.paperFaint;
  const dbLabel =
    recording && lastDb.current != null && Number.isFinite(lastDb.current)
      ? `${lastDb.current.toFixed(1)} dB`
      : '—';

  return (
    <View className="flex-1 items-center justify-center px-6">
      <View className="flex-row items-center" style={{ height: 140 }}>
        {levels.map((v, i) => {
          const h = Math.max(3, v * 110);
          return (
            <View
              key={i}
              style={{
                width: 3,
                height: h,
                marginHorizontal: 1.5,
                borderRadius: 1.5,
                backgroundColor: colour,
                opacity: recording ? 1 : 0.45,
              }}
            />
          );
        })}
      </View>
      <Text className="font-mono text-[11px] text-paper-faint mt-3">{dbLabel}</Text>
    </View>
  );
}
