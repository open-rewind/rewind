// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';

const host =
  (name: string) =>
  ({children, ...props}: React.PropsWithChildren<Record<string, unknown>>) =>
    React.createElement(name, props, children);

jest.unstable_mockModule('react-native', () => ({
  Modal: host('Modal'),
  Pressable: host('Pressable'),
  ScrollView: host('ScrollView'),
  View: host('View'),
  Dimensions: {get: () => ({width: 360, height: 800})},
  StatusBar: {currentHeight: 24},
  StyleSheet: {create: (styles: unknown) => styles},
}));
jest.unstable_mockModule('react-native-safe-area-context', () => ({
  SafeAreaProvider: host('SafeAreaProvider'),
  SafeAreaView: host('SafeAreaView'),
}));
jest.unstable_mockModule('../../rewind-ui/components/Pager', () => ({default: host('Pager')}));
jest.unstable_mockModule('../../rewind-ui/components/HeaderBar', () => ({
  default: host('HeaderBar'),
}));
jest.unstable_mockModule('../../rewind-ui/components/Spinkit', () => ({default: host('Spinner')}));
jest.unstable_mockModule('../../rewind-ui/components/Text', () => ({default: host('Text')}));
jest.unstable_mockModule('../../rewind-ui/locales', () => import('../../rewind-ui/locales/zh_CN'));
jest.unstable_mockModule('../../rewind-ui/utils', () => ({parseArtist: () => ''}));
jest.unstable_mockModule('./CommentBubble', () => ({default: host('CommentBubble')}));
const {default: CommentAnalysis} = await import('./CommentAnalysis');
const {default: HeaderBar} = await import('../../rewind-ui/components/HeaderBar');
const {Modal, Pressable} = await import('react-native');
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

test('热词详情与热词列表共用弹窗，两个返回入口逐层关闭', async () => {
  const close = jest.fn();
  let view!: renderer.ReactTestRenderer;
  await act(async () => {
    view = renderer.create(
      <CommentAnalysis hotComments={[]} wordscloud={['回听']} loadWordsCloudDone onClose={close} />,
    );
  });
  await act(async () => view.root.findByType(Pressable).props.onPress());
  expect(view.root.findAllByType(Modal)).toHaveLength(1);
  expect(view.root.findByType(HeaderBar).props.title).toBe('回听');
  await act(async () => view.root.findByType(Modal).props.onRequestClose());
  expect(close).not.toHaveBeenCalled();
  expect(view.root.findByType(HeaderBar).props.title).toBe('评论热词');
  await act(async () => view.root.findByType(HeaderBar).props.goBack());
  expect(close).toHaveBeenCalledTimes(1);
  await act(async () => view.unmount());
});
