// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import * as music from '../music-services';
import * as matching from './index';

test('换源候选保留单次录音对应的来源引用，并返回未成功响应的来源', async () => {
  const ctx = new Context();
  await ctx.use(music).await();
  await ctx.use(matching).await();
  const makeTrack = (sourceId: string, trackId: string, durationMs: number) => ({
    ref: {sourceId, trackId},
    title: '同一首歌',
    artists: ['歌手'],
    album: '专辑',
    durationMs,
  });
  const current = makeTrack('original', '1', 160_000);
  const candidate = makeTrack('other', '1', 160_900);
  ctx.sources.register({
    id: 'other',
    name: '另一个音源',
    search: async () => ({tracks: [candidate, makeTrack('other', 'live', 165_000), current]}),
    resolve: async () => {
      throw new Error('无需取流');
    },
  });
  ctx.sources.register({
    id: 'slow',
    name: '不可用测试源',
    search: async () => {
      throw new Error('请求失败');
    },
    resolve: async () => {
      throw new Error('无需取流');
    },
  });
  await expect(ctx.crossSource.alternatives(current)).resolves.toEqual({
    candidates: [candidate],
    failures: [{sourceId: 'slow', message: '请求失败'}],
  });
  await ctx.fiber.dispose();
});

test('本地标记匹配歌名和歌手，停用匹配后本地音源仍可用', async () => {
  const ctx = new Context();
  await ctx.use(music).await();
  const sourceId = 'org.openrewind.local';
  function track(id: string, title: string, artist: string, durationMs: number): Track {
    return {
      ref: {sourceId, trackId: id},
      title,
      artists: [artist],
      durationMs,
      catalogTrack: {path: 'content://media/' + id},
    };
  }
  ctx.sources.register({
    id: sourceId,
    name: '本地音乐',
    async search() {
      return {
        tracks: [
          track('1', '歌曲', '歌手', 120000),
          track('2', '歌手 - 文件名', '', 120000),
          track('3', '截取片段', '歌手', 60000),
        ],
      };
    },
    async resolve() {
      throw new Error('标记歌曲无需获取播放资源');
    },
  });
  const plugin = ctx.use(matching);
  try {
    await plugin.await();
    const service = ctx.crossSource;
    const signal = new AbortController().signal;
    const songs = [
      {name: '歌曲', singer: [{name: '歌手'}]},
      {name: '歌曲', singer: [{name: '其他歌手'}]},
      {name: '文件名', singer: [{name: '歌手'}]},
      {name: '截取片段', singer: [{name: '歌手'}]},
    ];
    await expect(service.localMatches(songs, {signal})).resolves.toEqual([
      'content://media/1',
      undefined,
      'content://media/2',
      undefined,
    ]);
    await plugin.dispose();
    expect(ctx.get('crossSource')).toBeUndefined();
    await expect(service.localMatches(songs, {signal})).rejects.toThrow('请求作用域已结束');
    expect(await ctx.sources.get(sourceId)?.search('', {signal})).toMatchObject({
      tracks: [expect.anything(), expect.anything(), expect.anything()],
    });
  } finally {
    await ctx.fiber.dispose();
  }
});
