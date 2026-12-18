// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import type {AppleEvent} from './backend';
import * as services from '../../src/host/music-services';
import * as queue from '../../src/host/queue';
import * as playback from '../../src/host/playback';
const NativeModules = {};
const listeners = new Set<(event: AppleEvent) => void>();
jest.unstable_mockModule('react-native', () => ({
  NativeModules,
  DeviceEventEmitter: {
    addListener(event: string, listener: (event: AppleEvent) => void) {
      expect(event).toBe('rewind.appleMusic');
      listeners.add(listener);
      return {remove: () => listeners.delete(listener)};
    },
  },
}));
const apple = await import('./index');

const item = {id: '6798551300', title: '曲目', artist: '歌手', durationMs: 90000};
const track: Track = {
  ref: {sourceId: apple.name, trackId: item.id},
  title: item.title,
  artists: [item.artist],
  durationMs: item.durationMs,
};
const emit = (sessionId: string, status: AppleEvent['status'], positionMs: number) =>
  listeners.forEach((listener) => listener({sessionId, status, positionMs}));

async function setup() {
  const ctx = new Context();
  const native = {
    start: jest.fn(async (id: string, _trackId: string, positionMs: number) =>
      emit(id, 'playing', positionMs),
    ),
    command: jest.fn(async (_id: string, _action: string, _position: number) => {}),
    search: jest.fn(async (_id: string, _query: string) => [item]),
    cancelSearch: jest.fn(),
  };
  Object.assign(NativeModules, {RewindAppleMusic: native});
  await ctx.use(services).await();
  await ctx.use(queue).await();
  await ctx.use(playback).await();
  const plugin = ctx.use(apple);
  await plugin.await();
  return {ctx, plugin, native, source: ctx.sources.get(apple.name)!};
}

test('搜索保留大编号，拒绝错误 ID，取消和停用撤回原生请求', async () => {
  const {ctx, plugin, native, source} = await setup();
  const {signal} = new AbortController();
  expect(await source.search('  ', {signal})).toEqual({tracks: []});
  expect(native.search).not.toHaveBeenCalled();
  expect((await source.search(' 歌手 ', {signal})).tracks).toEqual([track]);
  expect(native.search).toHaveBeenCalledWith(expect.any(String), '歌手');
  await expect(source.resolve('i.123', {signal})).rejects.toThrow('标识');
  native.search.mockImplementation(() => new Promise(() => {}));
  const abort = new AbortController();
  const first = source.search('一', {signal: abort.signal});
  abort.abort();
  await expect(first).rejects.toBeDefined();
  expect(native.cancelSearch).toHaveBeenCalledWith(native.search.mock.calls[1][0]);
  const second = expect(source.search('二', {signal})).rejects.toBeDefined();
  await plugin.dispose();
  await second;
  expect(native.cancelSearch).toHaveBeenCalledWith(native.search.mock.calls[2][0]);
  await ctx.fiber.dispose();
});

test('恢复队列不点播，播放后转发控制并隔离过期事件，停用只释放一次', async () => {
  const {ctx, plugin, native} = await setup();
  ctx.queue.replace([track]);
  await ctx.playback.prepare(42000);
  expect(native.start).not.toHaveBeenCalled();
  expect(ctx.playback.snapshot()).toMatchObject({status: 'paused', positionMs: 42000});
  await ctx.playback.play();
  const id = native.start.mock.calls[0][0];
  expect(native.start).toHaveBeenCalledWith(id, item.id, 42000);
  emit('stale', 'ended', 90000);
  expect(ctx.playback.snapshot()).toMatchObject({
    status: 'playing',
    positionMs: 42000,
    durationMs: 90000,
  });
  await ctx.playback.pause();
  emit(id, 'paused', 43000);
  await ctx.playback.seek(50000);
  await ctx.playback.play();
  await plugin.dispose();
  expect(listeners.size).toBe(0);
  expect(native.command.mock.calls).toEqual([
    [id, 'pause', 0],
    [id, 'seek', 50000],
    [id, 'play', 0],
    [id, 'release', 0],
  ]);
  emit(id, 'playing', 60000);
  expect(ctx.playback.snapshot().status).toBe('unavailable');
  await ctx.fiber.dispose();
});

test('单曲循环重新点播，曲终按回听队列进入其他音源', async () => {
  const {ctx, native} = await setup();
  const next = {...track, ref: {sourceId: 'other', trackId: 'other'}};
  ctx.sources.register({
    id: 'other',
    name: 'other',
    search: async () => ({tracks: []}),
    resolve: async () => ({kind: 'other', payload: null}),
  });
  const play = jest.fn();
  ctx.backends.register({
    id: 'other',
    name: 'other',
    supports: (kind) => kind === 'other',
    prepare: async () => ({
      play: () => {
        play();
      },
      pause: () => {},
      seek: () => {},
      snapshot: () => ({status: 'playing', positionMs: 0}),
      subscribe: () => () => {},
      dispose: () => {},
    }),
  });
  ctx.queue.replace([track, next]);
  ctx.queue.setRepeat('one');
  await ctx.playback.play();
  const first = native.start.mock.calls[0][0];
  emit(first, 'ended', 90000);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const second = native.start.mock.calls[1][0];
  expect(first).not.toBe(second);
  expect(native.start).toHaveBeenLastCalledWith(second, item.id, 0);
  ctx.queue.setRepeat('off');
  emit(first, 'ended', 90000);
  expect(ctx.playback.snapshot().entry?.track).toBe(track);
  emit(second, 'ended', 90000);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  expect(play).toHaveBeenCalledTimes(1);
  expect(ctx.playback.snapshot().entry?.track).toBe(next);
  await ctx.fiber.dispose();
});
