// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import {useSyncExternalStore} from 'react';
import renderer, {act} from 'react-test-renderer';
import type {TextStyle} from 'react-native';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
let scheme = 'light';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const NativeText = (_props: {style: TextStyle[]}) => null;
const Glyph = (_props: {color: string}) => null;
jest.unstable_mockModule('react-native', () => ({
  Dimensions: {get: () => ({width: 360, height: 800})},
  StatusBar: {currentHeight: 24},
  Platform: {OS: 'android'},
  PlatformColor: (resource: string) => ({resource_paths: [resource]}),
  useColorScheme: () => useSyncExternalStore(subscribe, () => scheme),
  Text: NativeText,
  View: 'View',
  TouchableOpacity: 'TouchableOpacity',
  StyleSheet: {
    flatten: (style: TextStyle | TextStyle[]) =>
      Array.isArray(style) ? Object.assign({}, ...style) : style,
  },
}));
jest.unstable_mockModule('react-native-vector-icons/lib/create-icon-set', () => ({
  default: () => Glyph,
}));
const {default: Text} = await import('../components/Text');
const {default: Icon} = await import('../components/Icon');
const {palette} = await import('./constants');
const {displayColors} = await import('./artworkColors');

test('普通文字和图标在原实例内随系统切换，显式播放器白字保持原色', async () => {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(
      <>
        <Text style={[{fontSize: 18}, {color: palette.secondaryText}]}>副标题</Text>
        <Text style={{color: '#fff'}}>歌词</Text>
        <Icon name="play" color={palette.accent} />
      </>,
    );
  });
  try {
    const [subtitle, lyric] = tree.root.findAllByType(NativeText);
    const glyph = tree.root.findByType(Glyph);
    for (const next of ['light', 'dark', 'light']) {
      await act(async () => {
        scheme = next;
        for (const listener of listeners) listener();
      });
      const colors = displayColors(next === 'light');
      expect(tree.root.findByType(Glyph)).toBe(glyph);
      expect(tree.root.findAllByType(NativeText)[0]).toBe(subtitle);
      expect(subtitle.props.style.at(-1).color).toBe(colors.secondaryText);
      expect(lyric.props.style.at(-1).color).toBe('#fff');
      expect(glyph.props.color).toBe(colors.accent);
    }
  } finally {
    await act(async () => tree.unmount());
  }
  expect(listeners.size).toBe(0);
});
