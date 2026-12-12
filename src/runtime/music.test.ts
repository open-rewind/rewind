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
import * as musicServices from '../host/music-services';
import * as queue from '../host/queue';
import * as playback from '../host/playback';
import * as history from '../host/history';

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

test('换源在准备成功后提交，保留暂停位置、插播和同曲的其他队列项', async () => {
  const {ctx} = await setup();
  const original = track('a');
  const candidate = track('b');
  const target = session().session;
  const pending = deferred<PlaybackSession>();
  const preparing = deferred<void>();
  await register(
    ctx,
    [source('a'), source('b'), source('c')],
    [
      {
        id: 'test',
        name: 'test',
        supports: () => true,
        async prepare(_, {track}) {
          if (track.ref.sourceId === 'c') throw new Error('拒绝播放');
          if (track.ref.sourceId === 'a') return session().session;
          preparing.resolve();
          return pending.promise;
        },
      },
    ],
  );
  ctx.queue.replace([original, original]);
  ctx.queue.insertNext([track('a', 'next')]);
  await ctx.playback.prepare(75000);
  const before = ctx.queue.snapshot();
  expect(await ctx.playback.switchSource(before.currentId!, track('c'))).toBe(false);
  expect(ctx.playback.failureFor(track('c').ref)).toBe('拒绝播放');
  expect(ctx.queue.snapshot()).toBe(before);
  const swap = ctx.playback.switchSource(before.currentId!, candidate);
  await preparing.promise;
  expect(ctx.queue.snapshot()).toBe(before);
  pending.resolve(target);
  expect(await swap).toBe(true);
  expect(target.play).not.toHaveBeenCalled();
  expect(ctx.playback.snapshot()).toMatchObject({
    entry: {track: candidate},
    status: 'paused',
    positionMs: 75000,
  });
  expect(ctx.queue.snapshot().entries[2].track).toBe(original);
  expect(ctx.queue.snapshot().upNext).toEqual(before.upNext);
  await ctx.playback.next();
  expect(ctx.playback.failureFor(track('c').ref)).toBeUndefined();
  expect(await ctx.playback.switchSource(before.currentId!, candidate)).toBe(false);
  await ctx.fiber.dispose();
});

test('本曲结束定时优先于循环与音源续播，并在手动切歌后撤销', async () => {
  const {ctx} = await setup();
  const first = session();
  const resume = jest.fn(() => false);
  await register(
    ctx,
    [source('a')],
    [{id: 'backend', name: 'test', supports: () => true, prepare: async () => first.session}],
  );
  ctx.playback.onEnded(resume);
  ctx.queue.replace([track('a'), track('a', 'two')]);
  ctx.queue.setRepeat('one');
  await ctx.playback.play();
  ctx.playback.setSleepAtEnd(true);
  first.change({status: 'ended', positionMs: 1000});
  expect(ctx.playback.snapshot()).toMatchObject({
    sleepAtEnd: false,
    status: 'paused',
    positionMs: 0,
  });
  expect(resume).not.toHaveBeenCalled();
  expect(first.session.play).toHaveBeenCalledTimes(1);
  ctx.playback.setSleepAtEnd(true);
  ctx.queue.next();
  expect(ctx.playback.snapshot().sleepAtEnd).toBeFalsy();
  await ctx.fiber.dispose();
});

test('换源期间跳歌会释放迟到的会话', async () => {
  const {ctx} = await setup();
  const pending = deferred<PlaybackSession>();
  const preparing = deferred<void>();
  const stale = session().session;
  await register(
    ctx,
    [source('a'), source('b')],
    [
      {
        id: 'test',
        name: 'test',
        supports: () => true,
        async prepare(_, {track}) {
          if (track.ref.sourceId === 'a') return session().session;
          preparing.resolve();
          return pending.promise;
        },
      },
    ],
  );
  ctx.queue.replace([track('a'), track('a', 'two')]);
  await ctx.playback.play();
  const swap = ctx.playback.switchSource(ctx.queue.snapshot().currentId!, track('b'));
  await preparing.promise;
  await ctx.playback.next();
  pending.resolve(stale);
  expect(await swap).toBe(false);
  expect(stale.dispose).toHaveBeenCalledTimes(1);
  expect(ctx.playback.snapshot().entry?.track.title).toBe('two');
  await ctx.fiber.dispose();
});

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
  expect(ctx.queue.next()).toBe(true);
  expect(ctx.queue.snapshot().currentId).toBe(entries[1].entryId);
  ctx.queue.remove(entries[2].entryId);
  expect(ctx.queue.snapshot().currentId).toBe(entries[1].entryId);
  await ctx.fiber.dispose();
});

test.each([false, true])('重排队列保留当前项和重复曲目的身份（随机：%s）', async (shuffle) => {
  const {ctx} = await setup();
  ctx.queue.restore({
    tracks: [track('a'), track('a'), track('b'), track('c')],
    index: 2,
    shuffle,
    repeat: 'all',
    order: [0, 1, 2, 3],
  });
  const {entries, currentId} = ctx.queue.snapshot();
  const [first, second, current, next] = entries.map(({entryId}) => entryId);
  ctx.queue.moveUpcoming(current, 'earlier');
  ctx.queue.moveUpcoming(next, 'earlier');
  ctx.queue.moveUpcoming(second, 'later');
  expect(ctx.queue.snapshot().order).toEqual([first, second, current, next]);
  ctx.queue.moveUpcoming(first, 'earlier');
  expect(ctx.queue.snapshot().order).toEqual([next, second, current, first]);
  expect(ctx.queue.snapshot().currentId).toBe(currentId);
  expect(ctx.queue.snapshot().entries.map(({entryId}) => entryId)).toEqual(
    shuffle ? [first, second, current, next] : [next, second, current, first],
  );
  expect(ctx.queue.next()).toBe(true);
  expect(ctx.queue.snapshot().currentId).toBe(first);
  const before = ctx.queue.snapshot();
  const changes = jest.fn();
  const stopWatching = ctx.queue.subscribe(changes);
  ctx.queue.moveUpcoming(second, {toEntryId: first});
  expect(ctx.queue.snapshot()).toBe(before);
  ctx.queue.moveUpcoming(current, {toEntryId: next});
  expect(ctx.queue.snapshot().currentId).toBe(first);
  expect(ctx.queue.snapshot().order).toEqual([current, next, second, first]);
  expect(changes).toHaveBeenCalledTimes(1);
  await stopWatching();
  await ctx.fiber.dispose();
});

test('随机顺序中的下一首插入保留重复歌曲，恢复顺序不改变当前歌曲', async () => {
  const {ctx} = await setup();
  ctx.queue.restore({
    tracks: [track('a'), track('b'), track('c')],
    index: 1,
    shuffle: true,
    repeat: 'all',
    order: [2, 1, 0],
  });
  const original = ctx.queue.snapshot();
  ctx.queue.insertNext([track('b'), track('b')]);
  const snapshot = ctx.queue.snapshot();
  expect(snapshot.entries.map(({track}) => track.ref.sourceId)).toEqual(['a', 'b', 'b', 'b', 'c']);
  expect(snapshot.currentId).toBe(original.currentId);
  expect(snapshot.order).toEqual([
    original.entries[2].entryId,
    original.currentId,
    snapshot.entries[2].entryId,
    snapshot.entries[3].entryId,
    original.entries[0].entryId,
  ]);
  ctx.queue.next();
  expect(ctx.queue.snapshot().currentId).toBe(snapshot.entries[2].entryId);
  ctx.queue.remove(snapshot.entries[2].entryId);
  expect(ctx.queue.snapshot().currentId).toBe(snapshot.entries[3].entryId);
  expect(() =>
    ctx.queue.restore({
      tracks: [track('a'), track('b')],
      index: 0,
      shuffle: true,
      repeat: 'all',
      order: [0, 0],
    }),
  ).toThrow('顺序');
  await ctx.fiber.dispose();
});

test('随机和循环独立设置，待播插曲可重排、消费与清空', async () => {
  const {ctx} = await setup();
  ctx.queue.replace([track('a'), track('b')], 0, {contextTitle: '合辑'});
  ctx.queue.setRepeat('off');
  ctx.queue.insertNext([track('b', '插曲一'), track('a', '插曲二')]);
  const [first, second] = ctx.queue.snapshot().upNext;
  ctx.queue.moveUpcoming(second, 'earlier');
  ctx.queue.setShuffle(true);
  expect(ctx.queue.snapshot()).toMatchObject({
    repeat: 'off',
    shuffle: true,
    upNext: [second, first],
    contextTitle: '合辑',
  });
  expect(ctx.queue.next()).toBe(true);
  expect(ctx.queue.snapshot()).toMatchObject({currentId: second, upNext: [first]});
  ctx.queue.clearUpcoming();
  expect(ctx.queue.snapshot().entries.some(({entryId}) => entryId === first)).toBe(false);
  ctx.queue.next();
  expect(ctx.queue.next()).toBe(false);
  ctx.queue.setRepeat('all');
  expect(ctx.queue.next()).toBe(true);
  expect(ctx.queue.snapshot().currentId).not.toBe(second);
  await ctx.fiber.dispose();
});

test('单曲循环重播当前会话，手动下一首仍切换歌曲', async () => {
  const {ctx} = await setup();
  const first = session();
  const second = session();
  await register(
    ctx,
    [source('a')],
    [
      {
        id: 'audio',
        name: 'audio',
        supports: () => true,
        prepare: async (resource) => (resource.payload === 'one' ? first.session : second.session),
      },
    ],
  );
  ctx.queue.replace([track('a'), track('a', 'two')]);
  ctx.queue.setRepeat('one');
  await ctx.playback.play();
  const replayed = deferred<void>();
  const unsubscribe = ctx.playback.subscribe(() => {
    if (ctx.playback.snapshot().status === 'playing' && ctx.playback.snapshot().positionMs === 0)
      replayed.resolve();
  });
  first.change({status: 'ended', positionMs: 100});
  await replayed.promise;
  expect(first.session.seek).toHaveBeenCalledWith(0);
  expect(first.session.dispose).not.toHaveBeenCalled();
  expect(ctx.playback.snapshot().entry?.track.ref.trackId).toBe('one');
  await ctx.playback.next();
  expect(second.session.play).toHaveBeenCalledTimes(1);
  expect(ctx.playback.snapshot().entry?.track.ref.trackId).toBe('two');
  await unsubscribe();
  await ctx.fiber.dispose();
});

test.each(['pause', 'switch', 'unload'] as const)(
  '结束扩展等待期间 %s 取消续播，迟到响应不能换歌',
  async (action) => {
    const {ctx} = await setup();
    const first = session();
    const second = session();
    await register(
      ctx,
      [source('a')],
      [
        {
          id: 'audio',
          name: 'audio',
          supports: () => true,
          prepare: async (resource) =>
            resource.payload === 'one' ? first.session : second.session,
        },
      ],
    );
    const handled = deferred<boolean>();
    let signal: AbortSignal | undefined;
    const hook = ctx.use({
      inject: ['playback'],
      apply(owner: Context) {
        owner.playback.onEnded((_entry, options) => {
          signal = options.signal;
          return handled.promise;
        });
      },
    });
    await hook.await();
    ctx.queue.replace([track('a'), track('a', 'two')]);
    await ctx.playback.play();
    first.change({status: 'ended', positionMs: 100});
    expect(signal?.aborted).toBe(false);
    if (action === 'pause') await ctx.playback.pause();
    else if (action === 'switch') await ctx.playback.next();
    else await hook.dispose();
    expect(signal?.aborted).toBe(true);
    const currentId = ctx.queue.snapshot().currentId;
    handled.resolve(false);
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(ctx.queue.snapshot().currentId).toBe(currentId);
    expect(first.session.play).toHaveBeenCalledTimes(1);
    expect(second.session.play).toHaveBeenCalledTimes(action === 'switch' ? 1 : 0);
    await ctx.fiber.dispose();
  },
);

test('历史按真实来源去重，恢复重复混合队列和进度时保持暂停，删除不会被进度事件写回', async () => {
  const saved = new Map<string, unknown>();
  const installHistory = async (ctx: Context) => {
    ctx.provide('storage', {
      async get<T>(key: string, fallback: T) {
        return saved.has(key) ? (saved.get(key) as T) : fallback;
      },
      async set(key: string, value: unknown) {
        saved.set(key, structuredClone(value));
      },
      async delete(key: string) {
        saved.delete(key);
      },
    });
    const fiber = ctx.use(history);
    await fiber.await();
    return fiber;
  };
  const first = await setup();
  const initial = session();
  await register(
    first.ctx,
    [source('a'), source('third.party')],
    [{id: 'audio', name: 'audio', supports: () => true, prepare: async () => initial.session}],
  );
  await installHistory(first.ctx);
  first.ctx.queue.restore({
    tracks: [track('a'), track('third.party'), track('a')],
    index: 1,
    shuffle: true,
    repeat: 'all',
    order: [2, 0, 1],
  });
  await first.ctx.playback.play();
  await first.ctx.history.record(track('a'));
  await first.ctx.playback.seek(15000);
  await first.ctx.history.saveProgress();
  expect(first.ctx.history.snapshot().map(({track}) => track.ref.sourceId)).toEqual([
    'a',
    'third.party',
  ]);
  await first.ctx.fiber.dispose();

  const restored = await setup();
  const resumed = session();
  await register(
    restored.ctx,
    [source('a'), source('third.party')],
    [{id: 'audio', name: 'audio', supports: () => true, prepare: async () => resumed.session}],
  );
  const historyFiber = await installHistory(restored.ctx);
  await restored.ctx.history.restore();
  expect(restored.ctx.queue.snapshot()).toMatchObject({
    shuffle: true,
    repeat: 'all',
    entries: [{track: track('a')}, {track: track('third.party')}, {track: track('a')}],
  });
  expect(restored.ctx.history.checkpoint()?.order).toEqual([2, 0, 1]);
  expect(restored.ctx.playback.snapshot()).toMatchObject({
    status: 'paused',
    positionMs: 15000,
    entry: {track: track('third.party')},
  });
  expect(resumed.session.seek).toHaveBeenCalledWith(15000);
  expect(resumed.session.play).not.toHaveBeenCalled();
  await restored.ctx.playback.play();
  await restored.ctx.history.remove([track('third.party').ref]);
  await restored.ctx.playback.seek(20000);
  await restored.ctx.history.saveProgress();
  expect(restored.ctx.history.snapshot().map(({track}) => track.ref.sourceId)).toEqual(['a']);
  await historyFiber.dispose();
  await restored.ctx.use(history).await();
  expect(restored.ctx.history.snapshot().map(({track}) => track.ref.sourceId)).toEqual(['a']);
  await restored.ctx.fiber.dispose();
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

test('缺少 MIDI 后端时标出资源类型，安装后原位重试并清除提示', async () => {
  const {ctx} = await setup();
  await register(ctx, [source('local', 'media.midi')], []);
  await ctx.playback.playTrack(track('local'));
  const entry = ctx.playback.snapshot().entry;
  expect(ctx.playback.snapshot()).toMatchObject({
    status: 'unavailable',
    missingBackendFor: 'media.midi',
  });
  await register(
    ctx,
    [],
    [
      {
        id: 'midi',
        name: 'MIDI',
        supports: (kind) => kind === 'media.midi',
        prepare: async () => session().session,
      },
    ],
  );
  await ctx.playback.play();
  expect(ctx.playback.snapshot()).toMatchObject({entry, status: 'playing', backendId: 'midi'});
  expect(ctx.playback.snapshot().missingBackendFor).toBeUndefined();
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

test('暂停恢复尚未准备完时点击播放会保留播放意图', async () => {
  const {ctx} = await setup();
  const prepared = deferred<PlaybackSession>();
  const entered = deferred<void>();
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
          entered.resolve();
          return prepared.promise;
        },
      },
    ],
  );
  ctx.queue.replace([track('a')]);
  const restoring = ctx.playback.prepare(12000);
  await entered.promise;
  const playing = ctx.playback.play();
  prepared.resolve(active.session);
  await Promise.all([restoring, playing]);
  expect(active.session.seek).toHaveBeenCalledWith(12000);
  expect(active.session.play).toHaveBeenCalledTimes(1);
  expect(ctx.playback.snapshot()).toMatchObject({status: 'playing', positionMs: 12000});
  await ctx.fiber.dispose();
});

test('撤回结束扩展产生的取消异常不会变成播放错误', async () => {
  const {ctx} = await setup();
  const active = session();
  await register(
    ctx,
    [source('a')],
    [{id: 'audio', name: 'audio', supports: () => true, prepare: async () => active.session}],
  );
  const hook = ctx.use({
    inject: ['playback'],
    apply(owner: Context) {
      owner.playback.onEnded(
        (_entry, {signal}) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(new Error('cancelled')), {once: true});
          }),
      );
    },
  });
  await hook.await();
  ctx.queue.replace([track('a')]);
  await ctx.playback.play();
  active.change({status: 'ended', positionMs: 100});
  await hook.dispose();
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(ctx.playback.snapshot().status).toBe('ended');
  expect(active.session.dispose).not.toHaveBeenCalled();
  await ctx.fiber.dispose();
});

test('暂停立即保存当前进度，不等待播放中的定时保存', async () => {
  const {ctx} = await setup();
  const active = session();
  const set = jest.fn(async (_key: string, _value: unknown) => {});
  ctx.provide('storage', {
    get: async <T>(_key: string, fallback: T) => fallback,
    set,
    delete: async () => {},
  });
  await register(
    ctx,
    [source('a')],
    [{id: 'audio', name: 'audio', supports: () => true, prepare: async () => active.session}],
  );
  await ctx.use(history).await();
  ctx.queue.replace([track('a')]);
  await ctx.playback.play();
  await ctx.playback.seek(34000);
  await ctx.playback.pause();
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(set).toHaveBeenLastCalledWith(
    'queue-history',
    expect.objectContaining({checkpoint: expect.objectContaining({positionMs: 34000})}),
  );
  await ctx.fiber.dispose();
});

test('恢复旧队列尚未完成时切换歌曲，新的播放仍计入历史和恢复位置', async () => {
  const {ctx} = await setup();
  const prepared = deferred<PlaybackSession>();
  const entered = deferred<void>();
  const old = session(),
    current = session();
  ctx.provide('storage', {
    get: async <T>(_key: string, _fallback: T) =>
      ({
        entries: [],
        shuffle: false,
        repeat: 'all',
        checkpoint: {
          tracks: [track('a', 'old'), track('a', 'new')],
          index: 0,
          shuffle: false,
          repeat: 'all',
          positionMs: 1000,
        },
      }) as T,
    set: async () => {},
    delete: async () => {},
  });
  await register(
    ctx,
    [source('a')],
    [
      {
        id: 'audio',
        name: 'audio',
        supports: () => true,
        async prepare(resource) {
          if (resource.payload === 'old') {
            entered.resolve();
            return prepared.promise;
          }
          return current.session;
        },
      },
    ],
  );
  await ctx.use(history).await();
  const restoring = ctx.history.restore();
  await entered.promise;
  await ctx.playback.next();
  await ctx.playback.seek(2000);
  await ctx.playback.pause();
  expect(ctx.history.snapshot().map(({track}) => track.ref.trackId)).toEqual(['new']);
  expect(ctx.history.checkpoint()).toMatchObject({index: 1, positionMs: 2000});
  prepared.resolve(old.session);
  await restoring;
  expect(old.session.dispose).toHaveBeenCalledTimes(1);
  expect(old.session.play).not.toHaveBeenCalled();
  expect(ctx.history.checkpoint()).toMatchObject({index: 1, positionMs: 2000});
  await ctx.fiber.dispose();
});
