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
import type {Playlist} from '../../plugins/playlists';
import * as uiPlugin from '../../plugins/ui';
import * as musicPlugin from '../../plugins/music-services';
import * as queuePlugin from '../../plugins/queue';
import * as playbackPlugin from '../../plugins/playback';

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
const shellPlugin = await import('../../plugins/app-shell');
const playlistsPlugin = await import('../../plugins/playlists');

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
  const entry = ctx.ui.root();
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
  const page = ctx.extend({pluginId: 'page-owner'}).inject(['ui'], (owner) => {
    owner.ui.registerPage({id: 'page', title: '页面', component: Page});
  });
  await page;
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

test('官方布局向页面传递拥有者上下文，撤回页面和布局会完成实际组件卸载', async () => {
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
  const shell = ctx.extend({pluginId: 'shell'}).use(shellPlugin);
  await shell;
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
  expect(ctx.ui.root()).toBeDefined();
  await act(async () => {
    stopping = shell.dispose();
  });
  await stopping;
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

test('播放服务撤回后歌单和管理页面保留，重新启用恢复播放能力', async () => {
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
  expect(ctx.ui.pages().map((page) => page.id)).toContain('playlists');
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
