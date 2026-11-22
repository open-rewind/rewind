// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import type {
  MusicSource,
  PlaybackBackend,
  PlaybackSession,
  SessionSnapshot,
  Track,
} from '@openrewind/music';
import * as musicServices from '../../plugins/music-services';
import * as queue from '../../plugins/queue';
import * as playback from '../../plugins/playback';

const track = (sourceId: string, trackId = 'one'): Track => ({
  ref: {sourceId, trackId},
  title: trackId,
  artists: ['Artist'],
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return {promise, resolve};
}

function source(id: string, kind = 'audio'): MusicSource {
  return {
    id,
    name: id,
    async search() {
      return {tracks: [track(id)]};
    },
    async resolve(trackId) {
      return {kind, payload: trackId};
    },
  };
}

function session(log: string[] = [], label = 'session') {
  let state: SessionSnapshot = {status: 'ready', positionMs: 0};
  const listeners = new Set<() => void>();
  const change = (next: SessionSnapshot) => {
    state = next;
    for (const listener of listeners) listener();
  };
  const result: PlaybackSession = {
    snapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    play: jest.fn(() => {
      log.push(label + ':play');
      change({...state, status: 'playing'});
    }),
    pause: jest.fn(() => change({...state, status: 'paused'})),
    seek: jest.fn((positionMs: number) => change({...state, positionMs})),
    dispose: jest.fn(() => {
      log.push(label + ':dispose');
    }),
  };
  return {session: result, change};
}

async function setup() {
  const ctx = new Context();
  const registryFiber = ctx.use(musicServices);
  const queueFiber = ctx.use(queue);
  const playbackFiber = ctx.use(playback);
  await Promise.all([registryFiber.await(), queueFiber.await(), playbackFiber.await()]);
  return {ctx, registryFiber, queueFiber, playbackFiber};
}

async function register(ctx: Context, sources: MusicSource[], backends: PlaybackBackend[]) {
  const fiber = ctx.use({
    inject: ['sources', 'backends'],
    apply(owner: Context) {
      for (const entry of sources) owner.sources.register(entry);
      for (const entry of backends) owner.backends.register(entry);
    },
  });
  await fiber.await();
  return fiber;
}

test('注册与订阅归调用插件所有，撤回后仍可重新注册', async () => {
  const {ctx} = await setup();
  const observed = jest.fn();
  const observer = ctx.use({
    inject: ['sources'],
    apply(owner: Context) {
      owner.sources.subscribe(observed);
    },
  });
  await observer.await();
  const provider = await register(ctx, [source('a')], []);
  expect(ctx.sources.list().map(({id}) => id)).toEqual(['a']);
  expect(observed).toHaveBeenCalledTimes(1);
  await observer.dispose();
  await provider.dispose();
  expect(ctx.sources.list()).toEqual([]);
  expect(observed).toHaveBeenCalledTimes(1);
  await register(ctx, [source('a')], []);
  expect(ctx.sources.list()).toHaveLength(1);
  await ctx.fiber.dispose();
});

test('重复歌曲拥有独立队列项，删除和切换不按曲目标识混淆', async () => {
  const {ctx} = await setup();
  ctx.queue.replace([track('a'), track('a'), track('b')]);
  const entries = ctx.queue.snapshot().entries;
  expect(new Set(entries.map(({entryId}) => entryId)).size).toBe(3);
  ctx.queue.select(entries[1].entryId);
  ctx.queue.remove(entries[0].entryId);
  expect(ctx.queue.snapshot().currentId).toBe(entries[1].entryId);
  expect(ctx.queue.next()).toBe(true);
  expect(ctx.queue.snapshot().currentId).toBe(entries[2].entryId);
  expect(ctx.queue.next()).toBe(false);
  ctx.queue.remove(entries[2].entryId);
  expect(ctx.queue.snapshot().currentId).toBe(entries[1].entryId);
  await ctx.fiber.dispose();
});

test('混合队列按资源选择后端，旧会话释放后才准备下一项', async () => {
  const {ctx} = await setup();
  const log: string[] = [];
  const first = session(log, 'file');
  const second = session(log, 'catalog');
  await register(
    ctx,
    [source('a', 'file'), source('b', 'catalog')],
    [
      {
        id: 'file',
        name: 'file',
        supports: (kind) => kind === 'file',
        async prepare() {
          log.push('file:prepare');
          return first.session;
        },
      },
      {
        id: 'catalog',
        name: 'catalog',
        supports: (kind) => kind === 'catalog',
        async prepare() {
          log.push('catalog:prepare');
          return second.session;
        },
      },
    ],
  );
  ctx.queue.replace([track('a'), track('b')]);
  await ctx.playback.play();
  await ctx.playback.next();
  expect(log).toEqual([
    'file:prepare',
    'file:play',
    'file:dispose',
    'catalog:prepare',
    'catalog:play',
  ]);
  expect(ctx.playback.snapshot()).toMatchObject({
    status: 'playing',
    backendId: 'catalog',
    entry: {track: track('b')},
  });
  first.change({status: 'ended', positionMs: 100});
  expect(ctx.playback.snapshot().entry?.track.ref.sourceId).toBe('b');
  await ctx.fiber.dispose();
});

test('迟到 prepare 会释放其会话，不能恢复已切走的歌曲', async () => {
  const {ctx} = await setup();
  const preparing = deferred<PlaybackSession>();
  const entered = deferred<void>();
  const old = session();
  const current = session();
  let oldSignal: AbortSignal | undefined;
  await register(
    ctx,
    [source('a')],
    [
      {
        id: 'audio',
        name: 'audio',
        supports: () => true,
        async prepare(resource, options) {
          if (resource.payload === 'old') {
            oldSignal = options.signal;
            entered.resolve();
            return preparing.promise;
          }
          return current.session;
        },
      },
    ],
  );
  ctx.queue.replace([track('a', 'old'), track('a', 'current')]);
  const previous = ctx.playback.play();
  await entered.promise;
  await ctx.playback.next();
  expect(oldSignal?.aborted).toBe(true);
  preparing.resolve(old.session);
  await previous;
  expect(old.session.dispose).toHaveBeenCalledTimes(1);
  expect(old.session.play).not.toHaveBeenCalled();
  expect(ctx.playback.snapshot().entry?.track.ref.trackId).toBe('current');
  await ctx.fiber.dispose();
});

test('停用后端取消准备并保留混合队列，晚到会话仍被释放', async () => {
  const {ctx} = await setup();
  const preparing = deferred<PlaybackSession>();
  const entered = deferred<void>();
  const pending = session();
  await register(ctx, [source('a'), source('b')], []);
  const backend = await register(
    ctx,
    [],
    [
      {
        id: 'audio',
        name: 'audio',
        supports: () => true,
        async prepare() {
          entered.resolve();
          return preparing.promise;
        },
      },
    ],
  );
  ctx.queue.replace([track('a'), track('b')]);
  const snapshot = ctx.queue.snapshot();
  const playing = ctx.playback.play();
  await entered.promise;
  await backend.dispose();
  expect(ctx.playback.snapshot().status).toBe('unavailable');
  expect(ctx.queue.snapshot()).toBe(snapshot);
  preparing.resolve(pending.session);
  await playing;
  expect(pending.session.dispose).toHaveBeenCalledTimes(1);
  expect(pending.session.play).not.toHaveBeenCalled();
  await ctx.fiber.dispose();
});

test('核心服务消失会卸载播放消费者并释放当前会话', async () => {
  const {ctx, registryFiber, playbackFiber} = await setup();
  const active = session();
  await register(
    ctx,
    [source('a')],
    [
      {
        id: 'audio',
        name: 'audio',
        supports: () => true,
        async prepare() {
          return active.session;
        },
      },
    ],
  );
  ctx.queue.replace([track('a')]);
  await ctx.playback.play();
  await registryFiber.dispose();
  await playbackFiber.await();
  expect(active.session.dispose).toHaveBeenCalledTimes(1);
  expect(ctx.get('playback')).toBeUndefined();
  expect(ctx.queue.snapshot().entries).toHaveLength(1);
  await ctx.fiber.dispose();
});

test('后端错误立即撤回会话，首次重试等待释放后重新解析当前队列项', async () => {
  const {ctx} = await setup();
  const log: string[] = [];
  const failed = session(log, 'failed');
  const replacement = session(log, 'replacement');
  const releasing = deferred<void>();
  const released = deferred<void>();
  const subscribe = failed.session.subscribe;
  failed.session.subscribe = (listener) => {
    const unsubscribe = subscribe(listener);
    return () => {
      log.push('failed:unsubscribe');
      return unsubscribe();
    };
  };
  failed.session.dispose = jest.fn(async () => {
    log.push('failed:dispose:start');
    releasing.resolve();
    await released.promise;
    log.push('failed:dispose:end');
  });
  const resolve = jest.fn(async (trackId: string) => {
    log.push('source:resolve');
    return {kind: 'audio', payload: trackId};
  });
  let signal: AbortSignal | undefined;
  const prepare = jest.fn<PlaybackBackend['prepare']>(async (_resource, options) => {
    log.push('backend:prepare');
    if (!signal) {
      signal = options.signal;
      return failed.session;
    }
    return replacement.session;
  });
  try {
    await register(
      ctx,
      [{...source('a'), resolve}],
      [{id: 'audio', name: 'audio', supports: () => true, prepare}],
    );
    ctx.queue.replace([track('a'), track('a', 'next')]);
    const queueSnapshot = ctx.queue.snapshot();
    await ctx.playback.play();
    log.length = 0;

    failed.change({status: 'error', positionMs: 42, error: '播放后端已断开'});
    expect(signal?.aborted).toBe(true);
    expect(ctx.playback.snapshot()).toMatchObject({
      status: 'error',
      entry: queueSnapshot.entries[0],
      positionMs: 42,
      error: '播放后端已断开',
    });
    expect(ctx.queue.snapshot()).toBe(queueSnapshot);

    const retry = ctx.playback.play();
    await releasing.promise;
    expect(log).toEqual(['failed:unsubscribe', 'failed:dispose:start']);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(failed.session.play).toHaveBeenCalledTimes(1);
    failed.change({status: 'ended', positionMs: 42});
    expect(ctx.queue.snapshot()).toBe(queueSnapshot);
    released.resolve();
    await retry;
    expect(log).toEqual([
      'failed:unsubscribe',
      'failed:dispose:start',
      'failed:dispose:end',
      'source:resolve',
      'backend:prepare',
      'replacement:play',
    ]);
    expect(failed.session.dispose).toHaveBeenCalledTimes(1);
    expect(ctx.playback.snapshot()).toMatchObject({
      status: 'playing',
      entry: queueSnapshot.entries[0],
    });
  } finally {
    released.resolve();
    await ctx.fiber.dispose();
  }
});

test('暂停准备中的歌曲后晚到结果不会自动播放，再播放会重新解析', async () => {
  const {ctx} = await setup();
  const resolving = deferred<{kind: string; payload: unknown}>();
  const entered = deferred<void>();
  const active = session();
  const prepare = jest.fn(async () => active.session);
  await register(
    ctx,
    [
      {
        ...source('a'),
        async resolve() {
          entered.resolve();
          return resolving.promise;
        },
      },
    ],
    [{id: 'audio', name: 'audio', supports: () => true, prepare}],
  );
  ctx.queue.replace([track('a')]);
  const playing = ctx.playback.play();
  await entered.promise;
  await ctx.playback.pause();
  resolving.resolve({kind: 'audio', payload: 'one'});
  await playing;
  expect(prepare).not.toHaveBeenCalled();
  expect(ctx.playback.snapshot().status).toBe('paused');
  await ctx.playback.play();
  expect(prepare).toHaveBeenCalledTimes(1);
  expect(ctx.playback.snapshot().status).toBe('playing');
  await ctx.fiber.dispose();
});
