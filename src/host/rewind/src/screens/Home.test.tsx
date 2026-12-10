// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Context} from '@openrewind/core';
import * as music from '../../../music-services';
import * as ui from '../../../ui';
import {bindContext} from '../../../shared/rewind-ui/runtime';
import locales from '../../../shared/rewind-ui/locales/zh_CN';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const Button = (_props: {accessibilityLabel?: string}) => null;
jest.unstable_mockModule('react-native', () => ({
  Keyboard: {dismiss() {}},
  View: Host,
  Text: Host,
  Pressable: Button,
  StyleSheet: {create: <T,>(value: T) => value},
}));
jest.unstable_mockModule('react-native-safe-area-context', () => ({SafeAreaView: Host}));
jest.unstable_mockModule('react-native-reanimated', () => ({
  default: {View: Host},
  useAnimatedStyle: jest.fn(),
  useSharedValue: jest.fn(),
  withSpring: jest.fn(),
}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/ActionMenu', () => ({
  default: Host,
}));
jest.unstable_mockModule('../../../shared/rewind-ui/components', () => ({Icon: Host}));
jest.unstable_mockModule('../../../shared/rewind-ui/locales/index', () => ({default: locales}));
jest.unstable_mockModule('../../../shared/rewind-ui/theme/useDisplayColors', () => ({
  useDisplayColors: () => ({}),
}));
jest.unstable_mockModule('../../../shared/rewind-ui/utils/stopTimer', () => ({default: {}}));
jest.unstable_mockModule('../../../search/SearchPage', () => ({default: Host}));
jest.unstable_mockModule('./DiscoveryFeed', () => ({default: Host}));
const {default: Home} = await import('./Home');

test('设备歌单服务停用时，资料库按在线创建能力和当前登录状态显示入口', async () => {
  const ctx = new Context();
  await ctx.use(music);
  await ctx.use(ui);
  const release = bindContext(ctx);
  ctx.ui.registerPage({id: 'LibraryPlaylists', title: '歌单', component: () => null});
  let userId: string | undefined;
  const listeners = new Set<() => void>();
  const plugin = ctx.use({
    inject: ['sources', 'catalogAccounts'],
    apply(owner: Context) {
      owner.sources.register({
        id: 'online',
        name: '在线',
        search: async () => ({tracks: []}),
        resolve: async () => {
          throw new Error('未使用');
        },
        playlists: {
          list: async () => [],
          tracks: async () => [],
          create: async (title) => ({id: 'list', title}),
        },
      });
      owner.catalogAccounts.register({
        id: 'online',
        page: 'login',
        snapshot: () => (userId ? {loginProfile: {userId}} : {}),
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      });
    },
  });
  let view!: renderer.ReactTestRenderer;
  try {
    await plugin.await();
    await act(async () => {
      view = renderer.create(<Home tab="library" />);
    });
    const hasCreate = () =>
      view.root
        .findAllByType(Button)
        .some((button) => button.props.accessibilityLabel === locales.NEW_PLAYLIST);
    expect(hasCreate()).toBe(false);
    await act(async () => {
      userId = '42';
      for (const listener of listeners) listener();
    });
    expect(hasCreate()).toBe(true);
    await act(async () => {
      userId = undefined;
      for (const listener of listeners) listener();
    });
    expect(hasCreate()).toBe(false);
  } finally {
    await act(async () => view?.unmount());
    release();
    await ctx.fiber.dispose();
  }
});
