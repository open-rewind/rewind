// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {StyleSheet, View, useWindowDimensions} from 'react-native';
import type {PlayerState, PlayState} from '../../shared/rewind-ui/player/types';
import type {PlaybackMode} from '@openrewind/music';
import ControlIcon from './ControlIcon';
import PlayButton from './PlayButton';
import SeekBar, {type SeekBarProps} from './SeekBar';
import buttons from './buttons';

interface Props extends Omit<SeekBarProps, 'loaded'>, PlaybackMode {
  entryId?: string;
  changeSong(direction: 'pre' | 'next'): void;
  togglePlay(): void;
  playState: PlayState;
  loadState: PlayerState['loadState'];
  toggleShuffle(): void;
  cycleRepeat(): void;
}

export default function PlaybackControls({
  entryId,
  duration,
  changeSong,
  togglePlay,
  playState,
  loadState,
  shuffle,
  repeat,
  toggleShuffle,
  cycleRepeat,
  ...seek
}: Props) {
  const {height} = useWindowDimensions();
  return (
    <>
      <SeekBar key={entryId} {...seek} duration={duration} loaded={loadState === 'ready'} />
      <View style={[styles.controls, {height: Math.min(100, Math.max(72, height * 0.12))}]}>
        <ControlIcon
          accessibilityLabel="随机播放"
          name={buttons.RANDOM.name}
          color={shuffle ? '#ff8090' : '#ffffffa0'}
          selected={shuffle}
          onPress={toggleShuffle}
          size={22}
        />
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
          color="#18191e"
          loadState={loadState}
          size={44}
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
        <ControlIcon
          accessibilityLabel={{off: '关闭循环', all: '列表循环', one: '单曲循环'}[repeat]}
          name={repeat === 'one' ? buttons.CIRLUATE.name : buttons.REPEAT.name}
          color={repeat === 'off' ? '#ffffffa0' : '#ff8090'}
          selected={repeat !== 'off'}
          onPress={cycleRepeat}
          size={22}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  controls: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly'},
  play: {width: 68, height: 68, borderRadius: 34, backgroundColor: '#fff'},
});
