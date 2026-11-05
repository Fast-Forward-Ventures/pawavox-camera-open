import React from 'react';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { tokens } from '@pawavox/ui';

type Tone = 'dark' | 'light';

type Props = {
  size?: number;
  tone?: Tone;
};

export function Logo({ size = 96, tone = 'dark' }: Props) {
  const fg = tone === 'dark' ? tokens.color.paper : tokens.color.ink;
  const bg = tone === 'dark' ? tokens.color.ink : tokens.color.paper;

  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <G transform="translate(140 152)">
        <Path
          d="M 70 0 L 270 0 A 290 290 0 0 1 270 580 L 168 700 Q 150 720 124 720 L 70 720 Q 40 720 40 690 L 40 30 Q 40 0 70 0 Z"
          fill={fg}
        />
        <Path
          d="M 618 170 L 687 124 Q 705 116 705 142 L 705 438 Q 705 464 687 456 L 618 410 Q 600 402 600 384 L 600 196 Q 600 178 618 170 Z"
          fill={fg}
        />
        <G fill={bg}>
          <Rect x={165} y={230} width={28} height={120} rx={14} />
          <Rect x={210} y={190} width={28} height={200} rx={14} />
          <Rect x={255} y={150} width={28} height={280} rx={14} />
          <Rect x={300} y={190} width={28} height={200} rx={14} />
          <Rect x={345} y={230} width={28} height={120} rx={14} />
        </G>
      </G>
    </Svg>
  );
}
