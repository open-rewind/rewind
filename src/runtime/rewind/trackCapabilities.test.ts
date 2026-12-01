// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, expect, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import * as music from '../../host/music-services';
import {bindContext} from '../../host/shared/rewind-ui/runtime';
import {getApi, getTrackKey} from '../../host/shared/catalog-ui/services/trackFields';
import {normalizeTrack} from '../../host/shared/catalog-ui/services/trackInfo';
import {trackActions, requireOnlineTrack} from '../../host/rewind-player/modals/trackCapabilities';
import {
  onlineCollection,
  addToLocalPlaylist,
} from '../../host/rewind-player/modals/collectionActions';
import type {TrackFields} from '../../host/shared/catalog-ui/services/track';
import type {NeteaseCatalog} from '@openrewind/music';

const contexts: Context[] = [];
const unbind: (() => void)[] = [];
afterEach(async () => {
  for (const dispose of unbind.splice(0)) dispose();
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose();
});
const thirdParty: TrackFields = {
  sourceRef: {sourceId: 'test.apple', trackId: 'opaque:1'},
  api: 'qqMusic',
  id: 1,
  mid: 'misleading-mid',
  name: '第三方曲目',
  singer: [{name: '歌手', mid: 'artist-mid'}],
  album: {name: '专辑', mid: 'album-mid'},
  coverUrl: 'https://third.example/cover',
  interval: 30,
  mv: {vid: 'video-mid'},
};

test('sourceRef优先于平台外观字段，第三方曲目只暴露通用菜单且展示元数据完整', () => {
  expect(getApi(thirdParty)).toBe('test.apple');
  expect(trackActions(thirdParty, 'netEase')).toEqual(['queue', 'collect']);
  expect(() => requireOnlineTrack(thirdParty, 'qqMusic')).toThrow('该音源未提供此平台操作');
  expect(normalizeTrack(thirdParty)).toMatchObject({
    api: 'test.apple',
    title: '第三方曲目',
    artists: ['歌手'],
    album: '专辑',
    artwork: 'https://third.example/cover',
    duration: 30000,
    source: thirdParty,
  });
});

test('本地歌单保存第三方引用与逐曲来源，跨来源相同ID不互相覆盖', () => {
  const netease = {api: 'netEase' as const, id: 1, name: '网易'};
  const previous = {...thirdParty, name: '旧标题'};
  const document = {
    opaque: true,
    playlists: [{id: 'local-list', title: '收藏', tracks: [previous, netease]}],
  };
  const result = addToLocalPlaylist(document, 0, [thirdParty], 'qqMusic');
  expect(result).toEqual({
    opaque: true,
    playlists: [
      {id: 'local-list', title: '收藏', tracks: [{...thirdParty, api: 'test.apple'}, netease]},
    ],
  });
  expect(document.playlists[0].tracks[0].name).toBe('旧标题');
  expect(result.playlists[0].tracks[0].sourceRef).toBe(thirdParty.sourceRef);
  expect(() => addToLocalPlaylist(document, 1, [thirdParty], 'qqMusic')).toThrow(
    '本地歌单已不存在',
  );
});

test('混合来源与第三方曲目不进入平台收藏，平台来源由引用确定', () => {
  const netease = {sourceRef: {sourceId: 'org.openrewind.netease', trackId: '1'}, api: 'qqMusic'};
  expect(onlineCollection([thirdParty], 'qqMusic')).toBeUndefined();
  expect(onlineCollection([netease, thirdParty], 'netEase')).toBeUndefined();
  expect(onlineCollection([netease], 'qqMusic')).toBe('netEase');
  expect(
    onlineCollection(
      [
        {api: 'qqMusic', mid: '1'},
        {api: 'netEase', id: 1},
      ],
      'qqMusic',
    ),
  ).toBeUndefined();
});

test('平台操作在执行时读取当前注册表，停用后的旧菜单得到明确错误', async () => {
  const ctx = new Context();
  contexts.push(ctx);
  await ctx.use(music).await();
  unbind.push(bindContext(ctx));
  const fiber = ctx.use({
    inject: ['sources'],
    apply(pluginContext: Context) {
      pluginContext.sources.register({
        id: 'org.openrewind.netease',
        name: '网易云音乐',
        catalog: {kind: 'netease', api: {} as NeteaseCatalog},
        trackActions: ['comment', 'download'],
        async search() {
          return {tracks: []};
        },
        async resolve() {
          throw new Error('此回归不播放');
        },
      });
      pluginContext.sources.register({
        id: 'test.apple',
        name: '第三方音源',
        trackActions: ['download'],
        search: async () => ({tracks: []}),
        resolve: async () => ({kind: 'test', payload: null}),
      });
    },
  });
  await fiber.await();
  const song = {sourceRef: {sourceId: 'org.openrewind.netease', trackId: '42'}, id: 42};
  expect(requireOnlineTrack(song)).toBe('netEase');
  expect(trackActions(song, undefined, ctx.sources)).toEqual([
    'queue',
    'collect',
    'comment',
    'download',
  ]);
  expect(trackActions(thirdParty, undefined, ctx.sources)).toEqual(['queue', 'collect']);
  await fiber.dispose();
  expect(() => requireOnlineTrack(song)).toThrow('网易云音源未启用');
  expect(trackActions(song, undefined, ctx.sources)).toEqual(['queue', 'collect']);
  expect(
    addToLocalPlaylist({playlists: [{title: '离线收藏', tracks: []}]}, 0, [song], 'netEase')
      .playlists[0].tracks,
  ).toHaveLength(1);
});

test('歌曲键编码完整来源和标识，分隔符与数值形式不会制造冲突', () => {
  expect(getTrackKey({sourceRef: {sourceId: 'one:two', trackId: 'three'}})).not.toBe(
    getTrackKey({sourceRef: {sourceId: 'one', trackId: 'two:three'}}),
  );
  expect(getTrackKey({api: 'netEase', id: 1})).toBe(getTrackKey({api: 'netEase', id: '1'}));
});
test('来源名称恰好等于旧平台别名时，sourceRef仍须精确匹配官方来源', () => {
  for (const sourceId of ['qqMusic', 'netEase', 'local']) {
    const track = {sourceRef: {sourceId, trackId: '1'}};
    expect(trackActions(track)).toEqual(['queue', 'collect']);
    expect(onlineCollection([track], 'qqMusic')).toBeUndefined();
  }
  expect(getTrackKey({sourceRef: {sourceId: 'qqMusic', trackId: '1'}})).not.toBe(
    getTrackKey({api: 'qqMusic', mid: '1'}),
  );
});
