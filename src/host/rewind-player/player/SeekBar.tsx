// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import Slider from '../../shared/rewind-ui/components/Slider';
import {useColorScheme} from 'react-native';
import {displayColors} from '../../shared/rewind-ui/theme/artworkColors';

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
  const colors = displayColors(useColorScheme() === 'light');
  return (
    <Slider
      accessibilityLabel="播放进度"
      disabled={!loaded || duration <= 0}
      style={{width: '100%', height: 44}}
      minimumTrackTintColor={colors.accent}
      maximumTrackTintColor={colors.border}
      thumbTintColor={colors.accent}
      maximumValue={Math.max(0, duration)}
      value={loaded ? Math.min(duration, Math.max(0, currentTime)) : 0}
      onSlidingStart={slidingStart}
      onValueChange={onSliderValueChange}
      onSlidingComplete={slidingEnd}
    />
  );
}
