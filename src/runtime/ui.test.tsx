// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {
  createElement,
  useCallback,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import renderer, {act} from 'react-test-renderer';
import {Context, PluginView, Service} from '@openrewind/core';
import type {Playlist} from '../host/playlists';
import * as uiPlugin from '../host/ui';
import * as musicPlugin from '../host/music-services';
import * as queuePlugin from '../host/queue';
import * as playbackPlugin from '../host/playback';
import {MusicLibrary} from '../host/music-library';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
const Host = ({children, ...props}: {children?: ReactNode}) =>
  createElement('View', props, children);
jest.unstable_mockModule('react-native', () => ({
  View: Host,
  Text: Host,
  Pressable: Host,
  ScrollView: Host,
  FlatList: Host,
  TextInput: Host,
  ActivityIndicator: Host,
  Alert: {alert: jest.fn()},
  BackHandler: {addEventListener: () => ({remove() {}})},
  StyleSheet: {create: <T,>(value: T) => value},
}));
const playlistsPlugin = await import('../host/playlists');
jest.unstable_mockModule('../host/shared/rewind-ui/settings/preferences', () => ({
  readSettings: async () => ({addPlaylistSongsToLibrary: {on: true}}),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return {promise, resolve, reject};
}

function Root({ctx}: {ctx: Context}) {
  useSyncExternalStore(
    useCallback((listener) => ctx.ui.subscribe(listener), [ctx]),
    useCallback(() => ctx.ui.getRevision(), [ctx]),
  );
  const entry = ctx.ui.stack().at(-1)?.page;
  return entry ? <PluginView entry={entry} /> : null;
}

test('PluginView 的真实 React 卸载提交完成后，页面 Cordis 作用域才结束', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  const events: string[] = [];
  function Page() {
    useLayoutEffect(
      () => () => {
        events.push('view cleanup');
      },
      [],
    );
    return null;
  }
  const page = ctx.extend({pluginId: 'page-owner'}).inject(['pages'], (owner) => {
    owner.pages.register({id: 'page', title: '页面', component: Page});
  });
  await page;
  expect(ctx.ui.pages('extension').map(({id}) => id)).toEqual(['page-owner/page']);
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<PluginView entry={ctx.ui.pages()[0]} />);
  });
  const stopping = page.dispose().then(() => {
    events.push('disposed');
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(ctx.ui.pages()).toEqual([]);
  expect(events).toEqual([]);
  await act(async () => {
    tree.unmount();
  });
  await stopping;
  expect(events).toEqual(['view cleanup', 'disposed']);
  await ctx.fiber.dispose();
});

test('页面渲染使用拥有者上下文，撤回页面会完成实际组件卸载', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  await ctx.use((provider) => {
    provider.provide('pageData', '页面服务');
  });
  const page = ctx.extend({pluginId: 'feature'}).inject(['ui', 'pageData'], (owner) => {
    owner.ui.registerPage({
      id: 'feature',
      title: '功能',
      component: ({ctx: context}) =>
        createElement(
          'Text',
          {testID: 'owner'},
          context.pluginId + '/' + (context as Context & {pageData: string}).pageData,
        ),
    });
  });
  await page;
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Root ctx={ctx} />);
  });
  expect(tree.root.findByProps({testID: 'owner'}).props.children).toBe('feature/页面服务');
  let stopping!: Promise<void>;
  await act(async () => {
    stopping = page.dispose();
  });
  await stopping;
  expect(tree.root.findAllByProps({testID: 'owner'})).toHaveLength(0);
  expect(tree.toJSON()).toBeNull();
  await act(async () => {
    tree.unmount();
  });
  await ctx.fiber.dispose();
});

async function playlistRuntime(
  write: (owner: string, value: readonly Playlist[]) => Promise<void>,
) {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  class Storage extends Service {
    constructor(owner: Context) {
      super(owner, 'storage');
    }
    async get<T>(_key: string, fallback: T) {
      return fallback;
    }
    async set(_key: string, value: readonly Playlist[]) {
      await write(this.ctx.pluginId, value);
    }
    async delete() {}
  }
  await ctx.use(Storage);
  const fiber = ctx.extend({pluginId: 'org.openrewind.playlists'}).use(playlistsPlugin);
  await fiber;
  return {ctx, fiber};
}

test('歌单串行写入成功后发布，写入失败保留旧状态且下一次编辑可重试', async () => {
  const first = deferred<void>();
  const writes: {owner: string; value: readonly Playlist[]}[] = [];
  const {ctx} = await playlistRuntime(async (owner, value) => {
    writes.push({owner, value});
    if (writes.length === 1) await first.promise;
  });
  const client = ctx.extend({pluginId: 'external-consumer'});
  const failed = client.playlists.create('失败歌单');
  const rejection = expect(failed).rejects.toThrow('磁盘写入失败');
  const next = client.playlists.create('保留歌单');
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(writes).toHaveLength(1);
  expect(ctx.playlists.snapshot()).toEqual([]);
  first.reject(new Error('磁盘写入失败'));
  await rejection;
  await next;
  expect(writes.map((write) => write.owner)).toEqual([
    'org.openrewind.playlists',
    'org.openrewind.playlists',
  ]);
  expect(ctx.playlists.snapshot().map((item) => item.title)).toEqual(['保留歌单']);
  expect(writes[1].value.map((item) => item.title)).toEqual(['保留歌单']);
  await ctx.fiber.dispose();
});

test('并发设备歌单编辑按标识合并，批量添加保留顺序，目标删除后拒绝收藏', async () => {
  const writing = deferred<void>();
  const gate = deferred<void>();
  let writes = 0;
  const {ctx} = await playlistRuntime(async () => {
    if (++writes === 2) {
      writing.resolve();
      await gate.promise;
    }
  });
  const one = {ref: {sourceId: 'org.openrewind.local', trackId: '1'}, title: '一', artists: []};
  const two = {...one, ref: {...one.ref, trackId: '2'}, title: '二'};
  const three = {...one, ref: {...one.ref, trackId: '3'}, title: '三'};
  await ctx.playlists.replace([
    {id: 'old', title: '旧', tracks: []},
    {id: 'chosen', title: '目标', tracks: [three, one]},
  ]);
  const removeOld = ctx.playlists.remove('old');
  await writing.promise;
  const create = ctx.playlists.create('新', 'file:///cover');
  const fresh = {...one, title: '一（新标题）'};
  const prepend = ctx.playlists.add('chosen', [two, fresh, two], 'start');
  gate.resolve();
  await Promise.all([removeOld, create, prepend]);
  expect(ctx.playlists.snapshot()).toEqual([
    {id: 'chosen', title: '目标', tracks: [two, fresh, three]},
    {id: expect.any(String), title: '新', artwork: 'file:///cover', tracks: []},
  ]);
  await ctx.playlists.removeTrack('chosen', [fresh, three]);
  expect(ctx.playlists.snapshot()[0].tracks).toEqual([two]);
  await ctx.playlists.remove('chosen');
  await expect(ctx.playlists.add('chosen', one)).rejects.toThrow('歌单不存在');
  expect(ctx.playlists.snapshot().map(({title, tracks}) => [title, tracks])).toEqual([['新', []]]);
  await ctx.fiber.dispose();
});

test('自动加入资料库失败后明确报告已保存歌单，重试不重复歌曲', async () => {
  const {ctx} = await playlistRuntime(async () => {});
  const libraryWrite = jest
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(new Error('磁盘空间不足'))
    .mockResolvedValue();
  const library = new MusicLibrary([], libraryWrite);
  ctx.provide('musicLibrary', library);
  await ctx.playlists.replace([{id: 'selected', title: '收藏', tracks: []}]);
  const song = {ref: {sourceId: 'org.openrewind.local', trackId: '1'}, title: '歌', artists: []};
  await expect(ctx.playlists.add('selected', song, 'start')).rejects.toThrow(
    '已加入歌单，自动加入资料库失败：磁盘空间不足',
  );
  expect(ctx.playlists.snapshot()[0].tracks).toEqual([song]);
  expect(library.snapshot()).toHaveLength(0);
  await ctx.playlists.add('selected', song, 'start');
  expect(ctx.playlists.snapshot()[0].tracks).toEqual([song]);
  expect(library.entry(song.ref)?.addedAt).toEqual(expect.any(Number));
  await ctx.fiber.dispose();
});

test('调整歌单与替换录音按原始来源定位，重复版本拒绝写入', async () => {
  const save = jest.fn(async () => {});
  const {ctx} = await playlistRuntime(save);
  try {
    const original = {ref: {sourceId: 'original', trackId: '1'}, title: '录音', artists: []};
    const other = {...original, ref: {sourceId: 'other', trackId: '1'}};
    const replacement = {...original, ref: {sourceId: 'replacement', trackId: '1'}};
    await ctx.playlists.replace([{id: 'mix', title: '跨音源歌单', tracks: [original, other]}]);
    await ctx.playlists.moveTrack('mix', other.ref, -1);
    await expect(ctx.playlists.replaceTrack('mix', original.ref, other)).rejects.toThrow('已包含');
    expect(save).toHaveBeenCalledTimes(2);
    await ctx.playlists.replaceTrack('mix', original.ref, replacement);
    expect(ctx.playlists.snapshot()[0].tracks).toEqual([other, replacement]);
  } finally {
    await ctx.fiber.dispose();
  }
});

test('播放服务撤回后歌单保留，重新启用恢复播放能力', async () => {
  const {ctx} = await playlistRuntime(async () => {});
  expect(ctx.playlists.canPlay()).toBe(false);
  await ctx.playlists.create('收藏');
  const before = ctx.playlists.snapshot();
  await ctx.use(musicPlugin);
  await ctx.use(queuePlugin);
  const playback = ctx.use(playbackPlugin);
  await playback;
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(ctx.playlists.canPlay()).toBe(true);
  await playback.dispose();
  expect(ctx.playlists.canPlay()).toBe(false);
  expect(ctx.playlists.snapshot()).toBe(before);
  const restarted = ctx.use(playbackPlugin);
  await restarted;
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(ctx.playlists.canPlay()).toBe(true);
  await ctx.fiber.dispose();
});

test('停用歌单插件会等待已接受的持久化写入', async () => {
  const writing = deferred<void>();
  const {ctx, fiber} = await playlistRuntime(async () => writing.promise);
  const saved = ctx.playlists.create('待保存');
  await new Promise((resolve) => setTimeout(resolve, 0));
  let stopped = false;
  const stopping = fiber.dispose().then(() => {
    stopped = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(stopped).toBe(false);
  writing.resolve();
  await saved;
  await stopping;
  expect(stopped).toBe(true);
  await ctx.fiber.dispose();
});

test('设备歌单持久化跨源同 ID 曲目，批量替换保留歌单标识', async () => {
  const writes: {owner: string; value: readonly Playlist[]}[] = [];
  const {ctx} = await playlistRuntime(async (owner, value) => {
    writes.push({owner, value: JSON.parse(JSON.stringify(value))});
  });
  await ctx.playlists.create('原歌单');
  const originalId = ctx.playlists.snapshot()[0].id;
  const tracks = [
    {ref: {sourceId: 'org.openrewind.local', trackId: '1'}, title: '本地', artists: []},
  ];
  const mixed = [
    ...tracks,
    {ref: {sourceId: 'org.openrewind.qqmusic', trackId: '1'}, title: 'QQ', artists: []},
  ];
  await ctx.playlists.add(originalId, mixed);
  expect(writes.at(-1)?.value[0].tracks).toEqual(mixed);
  const input = [
    {id: originalId, title: ' 更新后 ', artwork: 'https://example.org/cover', tracks: mixed},
    {title: '新歌单一', tracks: []},
    {title: '新歌单二', tracks: []},
  ];
  await ctx.extend({pluginId: 'rewind-ui'}).playlists.replace(input);
  const snapshot = ctx.playlists.snapshot();
  expect(snapshot.map(({title}) => title)).toEqual(['更新后', '新歌单一', '新歌单二']);
  expect(snapshot[0]).toMatchObject({
    id: originalId,
    artwork: 'https://example.org/cover',
    tracks: mixed,
  });
  expect(new Set(snapshot.map(({id}) => id)).size).toBe(3);
  expect(snapshot.every(({id}) => typeof id === 'string' && id.length > 0)).toBe(true);
  expect(snapshot[0].tracks).not.toBe(mixed);
  expect(input[0].title).toBe(' 更新后 ');
  expect(input[1]).not.toHaveProperty('id');
  expect(writes.at(-1)).toEqual({owner: 'org.openrewind.playlists', value: snapshot});
  expect(writes.at(-1)?.value[0].tracks.map(({ref}) => ref)).toEqual(mixed.map(({ref}) => ref));
  await ctx.fiber.dispose();
});

test('批量替换重复ID在写入前失败，既有快照与订阅保持不变', async () => {
  const write = jest.fn(async (_owner: string, _value: readonly Playlist[]) => {});
  const {ctx} = await playlistRuntime(write);
  await ctx.playlists.replace([{id: 'original', title: '原歌单', tracks: []}]);
  const snapshot = ctx.playlists.snapshot();
  const changed = jest.fn();
  const unsubscribe = ctx.playlists.subscribe(changed);
  await expect(
    ctx.playlists.replace([
      {id: 'duplicate', title: '一', tracks: []},
      {id: 'duplicate', title: '二', tracks: []},
    ]),
  ).rejects.toThrow('歌单标识重复');
  expect(ctx.playlists.snapshot()).toBe(snapshot);
  expect(write).toHaveBeenCalledTimes(1);
  expect(changed).not.toHaveBeenCalled();
  unsubscribe();
  await ctx.fiber.dispose();
});

test('批量替换写入失败保留旧快照，下次替换写入成功才发布', async () => {
  const writing = deferred<void>();
  let count = 0;
  const {ctx} = await playlistRuntime(async () => {
    if (++count === 2) await writing.promise;
  });
  await ctx.playlists.replace([{id: 'original', title: '原歌单', tracks: []}]);
  const snapshot = ctx.playlists.snapshot();
  const changed = jest.fn();
  ctx.playlists.subscribe(changed);
  const failed = ctx.playlists.replace([{id: 'changed', title: '未写入', tracks: []}]);
  const rejected = expect(failed).rejects.toThrow('磁盘不可写');
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  expect(ctx.playlists.snapshot()).toBe(snapshot);
  expect(changed).not.toHaveBeenCalled();
  writing.reject(new Error('磁盘不可写'));
  await rejected;
  expect(ctx.playlists.snapshot()).toBe(snapshot);
  expect(changed).not.toHaveBeenCalled();
  await ctx.playlists.replace([{id: 'original', title: '重试成功', tracks: []}]);
  expect(ctx.playlists.snapshot()).toEqual([{id: 'original', title: '重试成功', tracks: []}]);
  expect(changed).toHaveBeenCalledTimes(1);
  await ctx.fiber.dispose();
});
