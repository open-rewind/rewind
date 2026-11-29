// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {StyleSheet, View} from 'react-native';
import Text from '../../shared/rewind-ui/components/Text';
import {palette} from '../../shared/rewind-ui/theme/constants';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';
import type {PlayMode, PlayerState, PlayState} from '../../shared/rewind-ui/player/types';
import AnimatedPlayButton from './AnimatedPlayButton';
import ControlIcon from './ControlIcon';
import PlayButton from './PlayButton';
import SeekBar, {type SeekBarProps} from './SeekBar';
import buttons from './buttons';

interface Props extends Omit<SeekBarProps, 'loaded'> {
  playMode: PlayMode;
  onChangePlayStatus(): void;
  changeSong(direction: 'pre' | 'next'): void;
  togglePlay(): void;
  onNowPlaying(): void;
  playState: PlayState;
  loadState: PlayerState['loadState'];
}

export default function PlaybackControls({
  duration,
  currentTime,
  playMode,
  onChangePlayStatus,
  changeSong,
  togglePlay,
  onNowPlaying,
  playState,
  loadState,
  ...seek
}: Props) {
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
        <Text style={styles.time}>{timeFormatter.parseTime(duration)}</Text>
      </View>
      <View style={styles.controls}>
        <AnimatedPlayButton
          playMode={playMode}
          onPress={onChangePlayStatus}
          color={palette.secondaryText}
          size={22}
        />
        <ControlIcon
          accessibilityLabel="上一首"
          name={buttons.PREV.name}
          onPress={() => changeSong('pre')}
          color={palette.text}
          size={28}
        />
        <PlayButton
          playState={playState}
          onPress={togglePlay}
          color={palette.onAccent}
          loadState={loadState}
          size={32}
          spinSize={23}
          style={styles.play}
        />
        <ControlIcon
          accessibilityLabel="下一首"
          name={buttons.NEXT.name}
          onPress={() => changeSong('next')}
          color={palette.text}
          size={28}
        />
        <ControlIcon
          accessibilityLabel="播放队列"
          onPress={onNowPlaying}
          name={buttons.LIST.name}
          color={palette.secondaryText}
          size={22}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  times: {flexDirection: 'row', justifyContent: 'space-between', marginTop: -7, marginBottom: 8},
  time: {fontSize: 12, color: palette.secondaryText, fontVariant: ['tabular-nums']},
  controls: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  play: {width: 64, height: 64, borderRadius: 32, backgroundColor: palette.accent},
});
