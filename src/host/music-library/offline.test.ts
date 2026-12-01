// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import {Context} from '@openrewind/core';
import {MusicLibrary} from './index';
import * as registries from '../music-services';

interface Response {
  info(): {status: number; headers: Record<string, string>};
}
const files = new Set<string>();
const requests: {path: string; finish(): void; fail(error: Error): void}[] = [];
jest.unstable_mockModule('react-native-blob-util', () => ({
  default: {
    fs: {
      dirs: {DocumentDir: '/test'},
      isDir: async () => true,
      ls: async () => [],
      exists: async (path: string) => files.has(path),
      stat: async () => ({size: 120}),
      unlink: async (path: string) => {
        files.delete(path);
      },
    },
    config: ({path}: {path: string}) => ({
      fetch: () => {
        files.add(path);
        let fail!: (error: Error) => void;
        const pending = new Promise<Response>((resolve, reject) => {
          fail = reject;
          requests.push({
            path,
            finish: () => resolve({info: () => ({status: 200, headers: {}})}),
            fail,
          });
        });
        return Object.assign(pending, {cancel: () => fail(new Error('cancelled'))});
      },
    }),
  },
}));
const offline = await import('./offline');
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const track = (id: string) => ({ref: {sourceId: 'test', trackId: id}, title: id, artists: []});

async function prepare(persist: ConstructorParameters<typeof MusicLibrary>[1] = async () => {}) {
  requests.length = 0;
  files.clear();
  const ctx = new Context();
  ctx.provide('musicLibrary', new MusicLibrary([], persist));
  await ctx.use(registries);
  await ctx.inject(['sources'], (owner) => {
    owner.sources.register({
      id: 'test',
      name: '音源',
      trackActions: ['download'],
      search: async () => ({tracks: []}),
      resolve: async (id) => ({kind: 'media.uri', payload: {uri: 'https://example.test/' + id}}),
    });
  });
  await ctx.use(offline);
  return ctx;
}

test('专辑逐首下载，取消保留完成项，重试跳过已下载的歌曲', async () => {
  const ctx = await prepare();
  try {
    const tracks = ['one', 'two', 'three'].map(track);
    const batch = ctx.offlineMusic.saveAlbum('album', tracks);
    await tick();
    expect(requests).toHaveLength(1);
    requests[0].finish();
    await tick();
    expect(requests).toHaveLength(2);
    ctx.offlineMusic.cancelAlbum('album');
    await batch;
    expect(ctx.musicLibrary.snapshot().map(({track}) => track.title)).toEqual(['one']);
    expect(files.size).toBe(1);
    expect(ctx.offlineMusic.albumPending('album')).toBe(false);
    const resume = ctx.offlineMusic.saveAlbum('album', tracks);
    await tick();
    requests[2].finish();
    await tick();
    requests[3].finish();
    await resume;
    expect(ctx.musicLibrary.snapshot()).toHaveLength(3);
  } finally {
    await ctx.fiber.dispose();
  }
});

test('取消等待中的专辑保留其他页面的单曲下载，单曲取消会清理临时文件', async () => {
  const ctx = await prepare();
  try {
    const song = track('one');
    const single = ctx.offlineMusic.save(song);
    await tick();
    const batch = ctx.offlineMusic.saveAlbum('album', [song, track('two')]);
    ctx.offlineMusic.cancelAlbum('album');
    await batch;
    expect(ctx.offlineMusic.pending(song.ref)).toBe(true);
    expect(requests).toHaveLength(1);
    ctx.offlineMusic.cancel(song.ref);
    await single;
    expect(files.size).toBe(0);
    expect(ctx.musicLibrary.snapshot()).toHaveLength(0);
  } finally {
    await ctx.fiber.dispose();
  }
});

test('文件或索引写入失败时保留错误并清理尚未提交的下载', async () => {
  const ctx = await prepare(async () => {
    throw new Error('索引写入失败');
  });
  try {
    const tracks = [track('one'), track('two')];
    const batch = ctx.offlineMusic.saveAlbum('album', tracks);
    await tick();
    requests[0].fail(new Error('磁盘已满'));
    await expect(batch).rejects.toThrow('磁盘已满');
    const single = ctx.offlineMusic.save(tracks[0]);
    await tick();
    requests[1].finish();
    await expect(single).rejects.toThrow('索引写入失败');
    expect(files.size).toBe(0);
    expect(ctx.musicLibrary.snapshot()).toHaveLength(0);
    expect(ctx.offlineMusic.pending(tracks[0].ref)).toBe(false);
  } finally {
    await ctx.fiber.dispose();
  }
});
