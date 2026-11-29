// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import Slider from '../../shared/rewind-ui/components/Slider';
import {palette} from '../../shared/rewind-ui/theme/constants';

export interface SeekBarProps {
  duration: number;
  currentTime: number;
  loaded: boolean;
  slidingStart(value: number): void;
  onSliderValueChange(value: number): void;
  slidingEnd(value: number): void;
}

export default function SeekBar({
  duration,
  currentTime,
  loaded,
  slidingStart,
  onSliderValueChange,
  slidingEnd,
}: SeekBarProps) {
  return (
    <Slider
      accessibilityLabel="播放进度"
      disabled={!loaded || duration <= 0}
      style={{width: '100%', height: 44}}
      minimumTrackTintColor={palette.accent}
      maximumTrackTintColor="rgba(255,255,255,0.22)"
      thumbTintColor={palette.accent}
      maximumValue={Math.max(0, duration)}
      value={loaded ? Math.min(duration, Math.max(0, currentTime)) : 0}
      onSlidingStart={slidingStart}
      onValueChange={onSliderValueChange}
      onSlidingComplete={slidingEnd}
    />
  );
}
