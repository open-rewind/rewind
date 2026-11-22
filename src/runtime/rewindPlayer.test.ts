// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import * as queue from '../../plugins/queue';
import {
  fromTrack,
  getPlayerQueue,
  toTrack,
} from '../../plugins/shared/catalog-ui/services/cordisTracks';
import {bindContext} from '../../plugins/shared/rewind-ui/runtime';

jest.unstable_mockModule('../../plugins/shared/rewind-ui/storage', () => ({storage: {}}));
const {default: lastSong} = await import('../../plugins/shared/rewind-ui/storage/lastSong');
const {default: lastQueue} = await import('../../plugins/shared/rewind-ui/storage/lastQueue');
const {default: lastTime} = await import('../../plugins/shared/rewind-ui/storage/lastTime');

test('原播放器投影保留混合来源、重复队列条目与第三方曲目标识', async () => {
  const ctx = new Context();
  await ctx.use(queue).await();
  const thirdParty: Track = {
    ref: {sourceId: 'music.third-party', trackId: 'opaque:123'},
    title: 'Third',
    artists: ['Artist'],
    album: 'Album',
    artwork: 'https://example.org/cover.jpg',
    durationMs: 123000,
  };
  const netease = toTrack({
    api: 'netEase',
    id: 123,
    name: 'Netease',
    ar: [{name: 'Singer'}],
    al: {name: 'Album'},
    dt: 180000,
  });
  ctx.queue.replace([netease, thirdParty, thirdParty], 1);
  const projected = getPlayerQueue(ctx);
  expect(projected.api).toBe('music.third-party');
  expect(projected.playingIndex).toBe(1);
  expect(projected.songItemInfo).toMatchObject({
    song: 'Third',
    singer: [{name: 'Artist'}],
    uid: 'opaque:123',
  });
  expect(toTrack(projected.tracks[1]).ref).toEqual(thirdParty.ref);
  expect(toTrack(projected.tracks[0]).ref).toEqual(netease.ref);
  expect(getPlayerQueue(ctx)).toBe(projected);
  const entries = ctx.queue.snapshot().entries;
  expect(
    new Set(projected.tracks.map((song) => (song as {queueEntryId: string}).queueEntryId)).size,
  ).toBe(3);
  ctx.queue.select(entries[2].entryId);
  expect(getPlayerQueue(ctx).playingIndex).toBe(2);
  ctx.queue.remove(entries[1].entryId);
  expect(getPlayerQueue(ctx).playingIndex).toBe(1);
  expect(ctx.queue.snapshot().currentId).toBe(entries[2].entryId);
  ctx.queue.clear();
  expect(getPlayerQueue(ctx)).toMatchObject({
    tracks: [],
    songItem: null,
    api: null,
    playingIndex: null,
  });
  await ctx.fiber.dispose();
});

test('歌曲详情无损往返，电台节目解析 mainTrackId，本地媒体不依赖路径作为标识', () => {
  const original = {
    api: 'qqMusic' as const,
    songmid: 'mid',
    songid: 42,
    songname: 'Song',
    singer: [{mid: 'singer-mid', name: 'Singer'}],
    album: {mid: 'album-mid', name: 'Album'},
    file: {media_mid: 'media-mid'},
  };
  expect(fromTrack(toTrack(original))).toMatchObject(original);
  expect(toTrack({api: 'netEase', id: 12, mainTrackId: 34, name: 'Radio'}).ref.trackId).toBe('34');
  expect(toTrack({api: 'local', id: 9, path: '/music/file.mp3', name: 'Local'}).ref).toEqual({
    sourceId: 'org.openrewind.local',
    trackId: '9',
  });
});

test('界面根作用域无需注入history，停用时歌单浏览不受最近播放缺失阻塞', async () => {
  const ctx = new Context();
  let unbind: (() => void) | undefined;
  const view = ctx.use({
    apply(owner: Context) {
      unbind = bindContext(owner);
    },
  });
  await view.await();
  expect(await lastSong.get('netEase')).toBe(false);
  expect(await lastQueue.load()).toBeNull();
  expect(await lastTime.get()).toBe(0);
  expect(() => lastQueue.emit()).toThrow('最近播放服务未启用');
  const saved: Track = {
    ref: {sourceId: 'org.openrewind.netease', trackId: 'one'},
    title: 'Song',
    artists: [],
  };
  const provider = ctx.use({
    apply(owner: Context) {
      owner.provide('history', {
        last: () => saved,
        checkpoint: () => ({tracks: [saved], index: 0, positionMs: 1234}),
      });
    },
  });
  await provider.await();
  expect((await lastSong.get('netEase')) || undefined).toMatchObject({sourceRef: saved.ref});
  expect(await lastTime.get()).toBe(1.234);
  await provider.dispose();
  expect(await lastSong.get('netEase')).toBe(false);
  unbind?.();
  await ctx.fiber.dispose();
});
