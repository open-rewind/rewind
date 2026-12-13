// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Context} from '@openrewind/core';
import type {MusicAccountState} from '@openrewind/music';
import type {DiscoveryCard} from '@openrewind/music/discovery';
import * as music from '../../../music-services';
import * as ui from '../../../ui';
import {bindContext} from '../../../shared/rewind-ui/runtime';
import locales from '../../../shared/rewind-ui/locales/zh_CN';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children}: {children?: React.ReactNode}) =>
  React.createElement('View', {}, children);
const Row = (_props: {title: string; value?: string; onPress?: () => void}) => null;
jest.unstable_mockModule('@react-navigation/native', () => ({useScrollToTop() {}}));
jest.unstable_mockModule('react-native', () => ({
  View: Host,
  Text: Host,
  Pressable: Host,
  ScrollView: Host,
  ActivityIndicator: Host,
  useColorScheme: () => 'light',
  StyleSheet: {create: <T,>(value: T) => value},
}));
jest.unstable_mockModule('react-native-reanimated', () => ({
  default: {ScrollView: Host},
  useAnimatedScrollHandler: () => undefined,
  useSharedValue: () => ({set() {}}),
}));
jest.unstable_mockModule('react-native-linear-gradient', () => ({default: Host}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/CollapsingHeader', () => ({
  default: Host,
  LargeHeading: Host,
}));
jest.unstable_mockModule('../../../shared/rewind-ui/components/Artwork', () => ({default: Host}));
jest.unstable_mockModule('../../../rewind-library/ArtworkShelf', () => ({
  default: Host,
  ShelfHeading: Host,
  ShelfTile: Host,
}));
jest.unstable_mockModule('../../../shared/rewind-ui/theme/constants', () => ({palette: {}}));
jest.unstable_mockModule('../../../shared/rewind-ui/components', () => ({
  Icon: Host,
  PageContainer: Host,
}));
jest.unstable_mockModule('../../../shared/rewind-ui/locales/index', () => ({default: locales}));
jest.unstable_mockModule('../features/settings/SettingsList', () => ({
  Group: Host,
  SettingsList: Host,
  Row,
}));
jest.unstable_mockModule('../features/settings/SettingsPage', () => ({default: Host}));
const {default: MusicSourceScreen} = await import('./MusicSource');
const {default: DiscoveryFeed} = await import('./DiscoveryFeed');

test('音源页保留专属操作，账号推荐只在首页加载，退出账号时取消请求', async () => {
  const ctx = new Context();
  await ctx.use(music);
  await ctx.use(ui);
  const release = bindContext(ctx);
  const id = 'test.community';
  let state: MusicAccountState = {};
  let finish!: (items: readonly DiscoveryCard[]) => void;
  const load = jest.fn(
    (_signal: AbortSignal) =>
      new Promise<readonly DiscoveryCard[]>((resolve) => {
        finish = resolve;
      }),
  );
  const listeners = new Set<() => void>();
  const plugin = ctx.extend({pluginId: id}).use({
    inject: ['sources', 'catalogAccounts', 'discovery', 'pages'],
    apply(ctx: Context) {
      ctx.sources.register({
        id,
        name: '社区音乐',
        search: async () => ({tracks: []}),
        resolve: async () => {
          throw new Error('未使用');
        },
      });
      ctx.pages.register({id: 'login', title: '账号', component: () => null, entry: false});
      ctx.catalogAccounts.register({
        id,
        page: id + '/login',
        snapshot: () => state,
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      });
      ctx.discovery.register({
        id: id + '/tools',
        sourceId: id,
        title: '专属操作',
        icon: 'music',
        order: 1,
        open() {},
      });
      ctx.discovery.register({
        id: id + '/daily',
        sourceId: id,
        title: '账号推荐',
        slot: 'charts',
        requiresAccount: true,
        order: 1,
        load,
        open() {},
      });
    },
  });
  let view!: renderer.ReactTestRenderer;
  try {
    await plugin.await();
    await act(async () => {
      view = renderer.create(
        <MusicSourceScreen
          route={{key: 'source', name: 'MusicSource', params: {sourceId: id}}}
          navigation={{goBack() {}, navigate() {}}}
        />,
      );
    });
    const account = () =>
      view.root.findAllByType(Row).find(({props}) => props.title === locales.MANAGE_ACCOUNTS)!;
    const hasSection = () => view.root.findAllByProps({title: '账号推荐'}).length > 0;
    expect(view.root.findAllByType(Row)[0].props).toMatchObject({
      title: locales.MANAGE_ACCOUNTS,
      value: locales.SIGNED_OUT,
    });
    expect(hasSection()).toBe(false);
    await act(async () => account().props.onPress?.());
    expect(ctx.ui.currentPage).toBe(id + '/login');
    await act(async () => {
      state = {loginProfile: {userId: 7}};
      for (const update of listeners) update();
    });
    expect(account().props.value).toBe('已登录');
    await act(async () => {
      state = {loginProfile: {userId: 7, nickname: '听众'}};
      for (const update of listeners) update();
    });
    expect(account().props.value).toBe('听众');
    expect(view.root.findAllByProps({title: '专属操作'})).toHaveLength(1);
    expect(hasSection()).toBe(false);
    expect(load).not.toHaveBeenCalled();
    await act(async () => {
      view.update(<DiscoveryFeed ctx={ctx} />);
    });
    expect(view.root.findAllByProps({title: '专属操作'})).toHaveLength(0);
    expect(hasSection()).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    const signal = load.mock.calls[0][0];
    await act(async () => {
      state = {};
      for (const update of listeners) update();
    });
    expect(hasSection()).toBe(false);
    expect(signal.aborted).toBe(true);
    await act(async () => finish([{id: 'old', title: '旧账号的歌单', open() {}}]));
    expect(view.root.findAllByProps({title: '旧账号的歌单'})).toHaveLength(0);
    await act(async () => {
      await plugin.dispose();
      view.update(
        <MusicSourceScreen
          route={{key: 'source', name: 'MusicSource', params: {sourceId: id}}}
          navigation={{goBack() {}, navigate() {}}}
        />,
      );
    });
    expect(view.root.findAllByType(Row).map(({props}) => props.title)).toEqual([
      locales.FAVORITE_SOURCE_DISABLED,
    ]);
    expect(ctx.ui.currentPage).toBeUndefined();
    expect(listeners.size).toBe(0);
  } finally {
    await act(async () => view?.unmount());
    release();
    await ctx.fiber.dispose();
  }
});
