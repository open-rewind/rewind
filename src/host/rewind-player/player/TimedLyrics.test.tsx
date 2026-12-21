// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {jest} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import {parseTimedLyrics, type LyricRow} from '@openrewind/music';
import {getLyricIndex} from './lyricPosition';

jest.unstable_mockModule('react-native', () => ({
  StyleSheet: {create: <T,>(style: T) => style},
  Animated: {View: 'View'},
  ActivityIndicator: 'Spinner',
  Text: 'Word',
  View: 'View',
  Pressable: 'Button',
  FlatList: ({
    data,
    renderItem,
  }: {
    data: LyricRow[];
    renderItem(value: {item: LyricRow; index: number}): React.ReactNode;
  }) => renderItem({item: data[0], index: 0}),
}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Text', () => ({default: 'Text'}));
jest.unstable_mockModule('../../shared/rewind-ui/locales', () => ({
  default: {SEARCH_LRCLIB: 'Search LRCLIB'},
}));
const {default: LyricsView} = await import('./LyricsView');
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

test('进度采样之间点亮短字，暂停和回拖时立即按实际位置重置', async () => {
  jest.useFakeTimers();
  let tree!: renderer.ReactTestRenderer;
  const lyric = parseTimedLyrics('[1000,500](1000,100,0)今(1100,400,0)天');
  const props: React.ComponentProps<typeof LyricsView> = {
    lyric,
    position: {snapshot: () => 1, subscribe: () => () => {}},
    animatedOpacity: {} as React.ComponentProps<typeof LyricsView>['animatedOpacity'],
    showTrans: false,
    hasTrans: false,
    changeShowTrans() {},
    changeFontSize() {},
    lyricFontSize: 18,
    seekTo() {},
    onTap() {},
    loadLyrics() {},
    getLyricIndex,
    playState: 'playing',
  };
  const colors = () =>
    tree.root
      .findAll((n) => String(n.type) === 'Word' && ['今', '天'].includes(n.props.children))
      .map((n) => n.props.style.color);
  try {
    await act(async () => {
      tree = renderer.create(<LyricsView {...props} />);
    });
    expect(colors()).toEqual(['#fff', '#ffffff75']);
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(colors()).toEqual(['#fff', '#fff']);
    await act(async () => {
      tree.update(<LyricsView {...props} playState="paused" />);
    });
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(colors()).toEqual(['#fff', '#ffffff75']);
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});
