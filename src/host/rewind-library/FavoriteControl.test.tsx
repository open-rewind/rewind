// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Context} from '@openrewind/core';
import {MusicLibrary} from '../music-library';
import * as music from '../music-services';
import type {MusicAccountState} from '@openrewind/music';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Row = (_props: {title: string; onPress(): void}) => null;
const Icon = (_props: {accessibilityLabel: string; onPress(): void}) => null;
jest.unstable_mockModule('../shared/catalog-ui/platformPage', () => ({
  offerPlatformPage: jest.fn(),
}));
jest.unstable_mockModule('../shared/rewind-ui/modals/ActionRow', () => ({default: Row}));
jest.unstable_mockModule('../rewind-player/player/ControlIcon', () => ({default: Icon}));
jest.unstable_mockModule('../shared/rewind-ui/settings/preferences', () => ({
  readSettings: async () => ({addFavoritesToLibrary: {on: true}}),
}));
const {default: FavoriteControl, PlatformFavoriteControl} = await import('./FavoriteControl');

test('播放器收藏归回听，平台菜单确认状态随账号变化', async () => {
  const ctx = new Context();
  await ctx.use(music);
  const library = new MusicLibrary([], async () => {});
  ctx.provide('musicLibrary', library);
  const listeners = new Set<() => void>();
  let state: MusicAccountState = {loginProfile: {userId: '42'}};
  const set = jest.fn(async () => {});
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
    favorites: {
      async has() {
        return false;
      },
      set,
      async list() {
        return {tracks: []};
      },
    },
  });
  let view!: renderer.ReactTestRenderer;
  try {
    await act(async () => {
      view = renderer.create(
        <>
          <FavoriteControl ctx={ctx} track={track} player />
          <PlatformFavoriteControl ctx={ctx} track={track} />
        </>,
      );
    });
    expect(view.root.findByType(Row).props.title).toContain('加入');
    await act(async () => {
      view.root.findByType(Row).props.onPress();
    });
    expect(set).toHaveBeenCalledWith(track, true, expect.objectContaining({accountId: '42'}));
    expect(view.root.findByType(Icon).props.accessibilityLabel).toBe('收藏到回听');
    expect(library.entry(track.ref)).toBeUndefined();
    await act(async () => view.root.findByType(Icon).props.onPress());
    expect(library.entry(track.ref)).toMatchObject({liked: true, addedAt: expect.any(Number)});
    await act(async () => {
      state = {};
      for (const listener of listeners) listener();
    });
    expect(view.root.findByType(Row).props.title).toBe('登录测试音源');
    expect(view.root.findByType(Icon).props.accessibilityLabel).toBe('取消回听收藏');
  } finally {
    await act(async () => view?.unmount());
    await ctx.fiber.dispose();
  }
});

test('平台喜爱只读时，歌曲菜单与播放器明确编辑本机喜爱', async () => {
  const ctx = new Context();
  await ctx.use(music);
  const library = new MusicLibrary([], async () => {});
  ctx.provide('musicLibrary', library);
  const track = {ref: {sourceId: 'qq', trackId: 'mid'}, title: '歌', artists: []};
  const has = jest.fn(async () => false);
  ctx.sources.register({
    id: 'qq',
    name: 'QQ 音乐',
    async search() {
      return {tracks: []};
    },
    async resolve() {
      throw new Error('未使用');
    },
    favorites: {
      has,
      async list() {
        return {tracks: []};
      },
    },
  });
  let view!: renderer.ReactTestRenderer;
  try {
    await act(async () => {
      view = renderer.create(
        <>
          <FavoriteControl ctx={ctx} track={track} player />
          <FavoriteControl ctx={ctx} track={track} />
          <PlatformFavoriteControl ctx={ctx} track={track} />
        </>,
      );
    });
    expect(view.root.findByType(Row).props.title).toBe('收藏到回听');
    await act(async () => {
      view.root.findByType(Row).props.onPress();
    });
    expect(view.root.findByType(Icon).props.accessibilityLabel).toBe('取消回听收藏');
    expect(
      library
        .snapshot()
        .filter((entry) => entry.liked)
        .map((entry) => entry.track),
    ).toEqual([track]);
    expect(has).not.toHaveBeenCalled();
  } finally {
    await act(async () => view?.unmount());
    await ctx.fiber.dispose();
  }
});
