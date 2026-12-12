// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Context} from '@openrewind/core';
import {MusicLibrary} from '../music-library';
import {installFavoritePolicy} from '../music-library/favoritePolicy';
import * as music from '../music-services';
import type {MusicAccountState} from '@openrewind/music';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children}: React.PropsWithChildren) => <>{children}</>;
const Switch = (_props: {accessibilityLabel: string; onValueChange(value: boolean): void}) => null;
const Icon = (_props: {accessibilityLabel: string; onPress(): void; onLongPress(): void}) => null;
jest.unstable_mockModule('react-native', () => ({
  View: Host,
  Text: Host,
  Pressable: Host,
  Switch,
  StyleSheet: {create: <T,>(value: T) => value},
  useColorScheme: () => 'light',
}));
jest.unstable_mockModule('@openrewind/core/ui', () => ({FloatingSheet: Host}));
jest.unstable_mockModule('../shared/rewind-ui/modals/ActionRow', () => ({default: Host}));
jest.unstable_mockModule('../rewind-player/player/ControlIcon', () => ({default: Icon}));
const {default: FavoriteControl} = await import('./FavoriteControl');

test('默认存回听，改为同步原音源后长按可独立收藏，退出平台账号时回落回听', async () => {
  const ctx = new Context();
  await ctx.use(music);
  const library = new MusicLibrary([], async () => {});
  ctx.provide('musicLibrary', library);
  ctx.provide('storage', {
    get: async (_key, fallback) => fallback,
    set: async () => {},
    delete: async () => {},
  });
  ctx.provide('favoritePolicy', await installFavoritePolicy(ctx));
  expect(ctx.favoritePolicy.snapshot()).toBe('rewind');
  await ctx.favoritePolicy.setPolicy('source');
  const listeners = new Set<() => void>();
  let state: MusicAccountState = {loginProfile: {userId: '42'}};
  let platformLiked = false;
  const set = jest.fn(async (_track, liked: boolean) => {
    platformLiked = liked;
  });
  const track = {ref: {sourceId: 'online', trackId: '9'}, title: '九', artists: []};
  ctx.catalogAccounts.register({
    id: 'online',
    page: 'login',
    snapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  });
  ctx.sources.register({
    id: 'online',
    name: '测试音源',
    async search() {
      return {tracks: []};
    },
    async resolve() {
      throw new Error('未使用');
    },
    favorites: {has: async () => platformLiked, set, list: async () => ({tracks: []})},
  });
  let view!: renderer.ReactTestRenderer;
  try {
    await act(async () => {
      view = renderer.create(<FavoriteControl ctx={ctx} track={track} player />);
    });
    const heart = () => view.root.findByType(Icon).props;
    expect(heart().accessibilityLabel).toBe('喜爱');
    await act(async () => heart().onPress());
    expect(set).toHaveBeenCalledWith(track, true, expect.objectContaining({accountId: '42'}));
    expect(heart().accessibilityLabel).toBe('取消喜爱');
    expect(library.entry(track.ref)).toBeUndefined();
    await act(async () => heart().onLongPress());
    const local = () =>
      view.root.findAllByType(Switch).find((item) => item.props.accessibilityLabel === '回听喜爱')!
        .props;
    await act(async () => local().onValueChange(true));
    expect(library.entry(track.ref)?.liked).toBe(true);
    await act(async () => {
      state = {};
      for (const listener of listeners) listener();
    });
    await act(async () => heart().onPress());
    expect(library.entry(track.ref)).toBeUndefined();
    expect(set).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => view?.unmount());
    await ctx.fiber.dispose();
  }
});

test('同时收藏按双目标当前状态更新，保留其他来源的同 ID 曲目', async () => {
  const ctx = new Context();
  await ctx.use(music);
  const library = new MusicLibrary([], async () => {});
  ctx.provide('musicLibrary', library);
  const persist = jest.fn(async () => {});
  ctx.provide('storage', {
    get: async (_key, fallback) => fallback,
    set: persist,
    delete: async () => {},
  });
  const service = await installFavoritePolicy(ctx);
  const track = {ref: {sourceId: 'online', trackId: '9'}, title: '九', artists: []};
  const other = {...track, ref: {...track.ref, sourceId: 'other'}};
  await library.setLiked(other, true);
  let remote = true;
  ctx.catalogAccounts.register({
    id: 'online',
    page: 'login',
    snapshot: () => ({loginProfile: {userId: '42'}}),
    subscribe: () => () => {},
  });
  ctx.sources.register({
    id: 'online',
    name: '测试音源',
    search: async () => ({tracks: []}),
    resolve: async () => {
      throw new Error('未使用');
    },
    favorites: {
      has: async () => remote,
      set: async (_, liked) => {
        remote = liked;
      },
      list: async () => ({tracks: []}),
    },
  });
  await service.setPolicy('both');
  expect(persist).toHaveBeenCalledWith('favorite-policy', 'both');
  await service.toggle(track);
  expect(library.entry(track.ref)?.liked).toBe(true);
  expect(remote).toBe(true);
  await service.toggle(track);
  expect(library.entry(track.ref)).toBeUndefined();
  expect(remote).toBe(false);
  expect(library.entry(other.ref)?.liked).toBe(true);
  await ctx.fiber.dispose();
});
