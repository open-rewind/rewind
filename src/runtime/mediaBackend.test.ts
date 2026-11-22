// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {beforeEach, expect, jest, test} from '@jest/globals';
import {Context} from 'cordis';
import type {Track} from '@openrewind/music';

type Event = {sessionId: string; type: string; snapshot?: string; command?: string};
const events = new Set<(event: Event) => void>();
const native = {
  packageName: 'test.host',
  prepare: jest.fn<(id: string, endpoint: string, media: string) => Promise<string>>(),
  play: jest.fn<(id: string) => Promise<void>>(),
  pause: jest.fn<(id: string) => Promise<void>>(),
  seek: jest.fn<(id: string, position: number) => Promise<void>>(),
  release: jest.fn<(id: string) => Promise<void>>(),
};
jest.unstable_mockModule('react-native', () => ({
  NativeModules: {RewindPlayback: native},
  DeviceEventEmitter: {
    addListener: (_name: string, listener: (event: Event) => void) => {
      events.add(listener);
      return {remove: () => events.delete(listener)};
    },
  },
}));
const backendPlugin = await import('../../plugins/media-engine');
const musicPlugin = await import('../../plugins/music-services');
const ready = JSON.stringify({status: 'ready', positionMs: 0, durationMs: 3000});
const track: Track = {ref: {sourceId: 'test.source', trackId: 'one'}, title: 'One', artists: []};
const resource = {kind: 'media.uri', payload: {uri: 'content://media/audio/1'}};

beforeEach(() => {
  events.clear();
  native.prepare.mockReset().mockResolvedValue(ready);
  native.play.mockReset().mockResolvedValue(undefined);
  native.pause.mockReset().mockResolvedValue(undefined);
  native.seek.mockReset().mockResolvedValue(undefined);
  native.release.mockReset().mockResolvedValue(undefined);
});

async function boot() {
  const context = new Context();
  await context.use(musicPlugin).await();
  const fiber = context
    .extend({pluginId: 'test.backend'})
    .use(backendPlugin, backendPlugin.Config.parse({}));
  await fiber.await();
  return {context, fiber, backend: context.backends.get('test.backend')!};
}

test('准备保持静音，事件和释放按会话标识隔离', async () => {
  const {context, backend} = await boot();
  try {
    const session = await backend.prepare(resource, {signal: new AbortController().signal, track});
    const id = native.prepare.mock.calls[0][0];
    expect(native.play).not.toHaveBeenCalled();
    expect(session.snapshot().status).toBe('ready');
    for (const listener of events)
      listener({
        sessionId: 'old-session',
        type: 'state',
        snapshot: JSON.stringify({status: 'ended', positionMs: 3}),
      });
    expect(session.snapshot().status).toBe('ready');
    for (const listener of events)
      listener({
        sessionId: id,
        type: 'state',
        snapshot: JSON.stringify({status: 'playing', positionMs: 50}),
      });
    expect(session.snapshot().status).toBe('playing');
    await session.dispose();
    expect(native.release).toHaveBeenCalledWith(id);
    expect(events.size).toBe(0);
  } finally {
    await context.fiber.dispose();
  }
});

test('取消准备后迟到结果失效，插件卸载等待正在释放的会话', async () => {
  const {context, fiber, backend} = await boot();
  let finishPrepare!: (value: string) => void;
  let finishRelease!: () => void;
  native.prepare.mockImplementation(
    () =>
      new Promise((resolve) => {
        finishPrepare = resolve;
      }),
  );
  native.release.mockImplementation(
    () =>
      new Promise((resolve) => {
        finishRelease = resolve;
      }),
  );
  const abort = new AbortController();
  const preparing = backend.prepare(resource, {signal: abort.signal, track});
  abort.abort();
  expect(native.release).toHaveBeenCalledTimes(1);
  let unloaded = false;
  const unloading = fiber.dispose().then(() => {
    unloaded = true;
  });
  await Promise.resolve();
  expect(unloaded).toBe(false);
  const rejected = expect(preparing).rejects.toThrow('播放准备已取消');
  finishPrepare(ready);
  finishRelease();
  await rejected;
  await unloading;
  expect(native.release).toHaveBeenCalledTimes(1);
  expect(events.size).toBe(0);
  await context.fiber.dispose();
});

test('系统上下首经可选 playback 注入分发，忽略其他会话', async () => {
  const {context, backend} = await boot();
  const next = jest.fn(async () => {});
  const previous = jest.fn(async () => {});
  const playback = context.use((ctx) => {
    ctx.provide('playback', {next, previous});
  });
  await playback.await();
  try {
    const session = await backend.prepare(resource, {signal: new AbortController().signal, track});
    const id = native.prepare.mock.calls[0][0];
    for (const listener of events)
      listener({sessionId: 'other', type: 'command', command: 'nextTrack'});
    expect(next).not.toHaveBeenCalled();
    for (const listener of events) listener({sessionId: id, type: 'command', command: 'nextTrack'});
    expect(next).toHaveBeenCalledTimes(1);
    await playback.dispose();
    for (const listener of events)
      listener({sessionId: id, type: 'command', command: 'previousTrack'});
    expect(previous).not.toHaveBeenCalled();
    await session.dispose();
  } finally {
    await context.fiber.dispose();
  }
});
