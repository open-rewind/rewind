// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import Slider from '../../shared/rewind-ui/components/Slider';
import Text from '../../shared/rewind-ui/components/Text';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';

export interface SeekBarProps {
  duration: number;
  currentTime: number;
  loaded: boolean;
  slidingStart(value: number): void;
  slidingEnd(value: number): void;
}

export default function SeekBar({
  duration,
  currentTime,
  loaded,
  slidingStart,
  slidingEnd,
}: SeekBarProps) {
  const active = useRef(false);
  const [preview, setPreview] = useState<{elapsed: number; remaining: number}>();
  const showPosition = (position: number) => {
    const elapsed = Math.floor(position);
    const remaining = Math.floor(Math.max(0, duration - position));
    setPreview((previous) =>
      previous?.elapsed === elapsed && previous.remaining === remaining
        ? previous
        : {elapsed, remaining},
    );
  };
  return (
    <>
      <Slider
        accessibilityLabel="播放进度"
        disabled={!loaded || duration <= 0}
        style={styles.slider}
        minimumTrackTintColor="#ffffff"
        maximumTrackTintColor="#b4acb2"
        thumbTintColor="#ffffff"
        maximumValue={Math.max(0, duration)}
        value={loaded ? Math.min(duration, Math.max(0, currentTime)) : 0}
        onSlidingStart={(value) => {
          active.current = true;
          slidingStart(value);
          showPosition(value);
        }}
        onValueChange={(value) => {
          if (active.current) showPosition(value);
        }}
        onSlidingComplete={(value) => {
          active.current = false;
          setPreview(undefined);
          slidingEnd(value);
        }}
      />
      <View style={styles.times}>
        <Text style={styles.time}>{timeFormatter.parseTime(preview?.elapsed ?? currentTime)}</Text>
        <Text style={styles.time}>
          −{timeFormatter.parseTime(preview?.remaining ?? Math.max(0, duration - currentTime))}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  slider: {width: '100%', height: 44},
  times: {flexDirection: 'row', justifyContent: 'space-between', marginTop: -7, marginBottom: 8},
  time: {fontSize: 12, color: '#e8e5e9', fontVariant: ['tabular-nums']},
});
