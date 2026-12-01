// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {StyleSheet, View, useWindowDimensions} from 'react-native';
import Text from '../../shared/rewind-ui/components/Text';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';
import type {PlayerState, PlayState} from '../../shared/rewind-ui/player/types';
import ControlIcon from './ControlIcon';
import PlayButton from './PlayButton';
import SeekBar, {type SeekBarProps} from './SeekBar';
import buttons from './buttons';

interface Props extends Omit<SeekBarProps, 'loaded'> {
  changeSong(direction: 'pre' | 'next'): void;
  togglePlay(): void;
  playState: PlayState;
  loadState: PlayerState['loadState'];
}

export default function PlaybackControls({
  duration,
  currentTime,
  changeSong,
  togglePlay,
  playState,
  loadState,
  ...seek
}: Props) {
  const {height} = useWindowDimensions();
  return (
    <>
      <SeekBar
        {...seek}
        duration={duration}
        currentTime={currentTime}
        loaded={loadState === 'ready'}
      />
      <View style={styles.times}>
        <Text style={styles.time}>{timeFormatter.parseTime(currentTime)}</Text>
        <Text style={styles.time}>
          −{timeFormatter.parseTime(Math.max(0, duration - currentTime))}
        </Text>
      </View>
      <View style={[styles.controls, {height: Math.min(140, Math.max(54, height * 0.15))}]}>
        <ControlIcon
          accessibilityLabel="上一首"
          name={buttons.PREV.name}
          onPress={() => changeSong('pre')}
          color="#fff"
          size={40}
        />
        <PlayButton
          playState={playState}
          onPress={togglePlay}
          color="#fff"
          loadState={loadState}
          size={48}
          spinSize={23}
          style={styles.play}
        />
        <ControlIcon
          accessibilityLabel="下一首"
          name={buttons.NEXT.name}
          onPress={() => changeSong('next')}
          color="#fff"
          size={40}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  times: {flexDirection: 'row', justifyContent: 'space-between', marginTop: -7, marginBottom: 8},
  time: {fontSize: 12, color: '#e8e5e9', fontVariant: ['tabular-nums']},
  controls: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly'},
  play: {width: 64, height: 64},
});
