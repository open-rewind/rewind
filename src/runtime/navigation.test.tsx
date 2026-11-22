// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, test} from '@jest/globals';
import {createElement, useLayoutEffect} from 'react';
import renderer, {act} from 'react-test-renderer';
import {Context, PluginView, type PageInstance, type PluginViewProps} from '@openrewind/core';
import * as uiPlugin from '../../plugins/ui';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

test('菜单、设置与详情分组，带参详情保留独立实例和返回位置', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  await ctx.extend({pluginId: 'experience'}).inject(['ui'], (owner) => {
    owner.ui.registerPage({
      id: 'detail',
      title: '歌单',
      location: 'hidden',
      order: -20,
      component: () => null,
    });
    owner.ui.registerPage({
      id: 'settings',
      title: '设置',
      location: 'settings',
      order: -10,
      component: () => null,
    });
    owner.ui.registerPage({id: 'home', title: '首页', component: () => null});
  });
  try {
    expect(ctx.ui.currentPage).toBe('home');
    expect(ctx.ui.pages('menu').map(({id}) => id)).toEqual(['home']);
    expect(ctx.ui.pages('settings').map(({id}) => id)).toEqual(['settings']);
    const initial = ctx.ui.stack();
    expect(ctx.ui.stack()).toBe(initial);
    ctx.ui.navigate('detail', {playlistId: 'first'});
    const first = ctx.ui.stack().at(-1)!;
    ctx.ui.navigate('detail', {playlistId: 'second'});
    const second = ctx.ui.stack().at(-1)!;
    expect(second.key).not.toBe(first.key);
    expect(ctx.ui.stack().map(({page}) => page.id)).toEqual(['home', 'detail', 'detail']);
    expect(ctx.ui.back()).toBe(true);
    expect(ctx.ui.stack().at(-1)).toBe(first);
    expect(first.params).toEqual({playlistId: 'first'});
    expect(ctx.ui.back()).toBe(true);
    expect(ctx.ui.currentPage).toBe('home');
    expect(ctx.ui.back()).toBe(false);
  } finally {
    await ctx.fiber.dispose();
  }
});

test('原生返回同步现有实例，过期导航事件不能恢复弹出的页面', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  await ctx.inject(['ui'], (owner) => {
    owner.ui.registerPage({id: 'home', title: '首页', component: () => null});
    owner.ui.registerPage({id: 'detail', title: '详情', location: 'hidden', component: () => null});
  });
  try {
    ctx.ui.navigate('detail', {trackId: 'first'});
    const first = ctx.ui.stack();
    ctx.ui.navigate('detail', {trackId: 'second'});
    const outdated = ctx.ui.stack();
    expect(ctx.ui.syncStack(first.map(({key}) => key))).toBe(true);
    expect(ctx.ui.stack()).toEqual(first);
    const current = ctx.ui.stack();
    expect(ctx.ui.syncStack(outdated.map(({key}) => key))).toBe(false);
    expect(ctx.ui.syncStack([current[1].key, current[0].key])).toBe(false);
    expect(ctx.ui.syncStack([current[0].key, current[0].key])).toBe(false);
    expect(ctx.ui.syncStack([])).toBe(false);
    expect(ctx.ui.stack()).toBe(current);
    expect(ctx.ui.syncStack(current.map(({key}) => key))).toBe(true);
    expect(ctx.ui.stack()).toBe(current);
  } finally {
    await ctx.fiber.dispose();
  }
});

test('根布局重启以新首页实例开始，仍注册的扩展详情不会自动重开', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  await ctx.inject(['ui'], (owner) => {
    owner.ui.registerPage({id: 'detail', title: '详情', location: 'hidden', component: () => null});
  });
  const createRoot = () =>
    ctx.extend({pluginId: 'experience'}).inject(['ui'], (owner) => {
      owner.ui.registerPage({id: 'home', title: '首页', component: () => null});
      owner.ui.registerRoot(() => null);
    });
  let root = createRoot();
  await root;
  ctx.ui.navigate('detail', {trackId: 'first'});
  const previous = ctx.ui.stack();
  await root.dispose();
  root = createRoot();
  await root;
  try {
    expect(ctx.ui.pages().map(({id}) => id)).toContain('detail');
    expect(ctx.ui.stack().map(({page}) => page.id)).toEqual(['home']);
    expect(ctx.ui.stack()[0].key).not.toBe(previous[0].key);
    expect(ctx.ui.syncStack(previous.map(({key}) => key))).toBe(false);
    const home = ctx.ui.stack()[0];
    ctx.ui.navigate('detail', {trackId: 'second'});
    expect(ctx.ui.syncStack([home.key])).toBe(true);
    expect(ctx.ui.stack()).toEqual([home]);
  } finally {
    await ctx.fiber.dispose();
  }
});

test('撤回路由会清空它的整个实例栈，并等待前后台组件全部卸载', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  await ctx.inject(['ui'], (owner) => {
    owner.ui.registerPage({id: 'home', title: '首页', component: () => null});
  });
  const events: string[] = [];
  function Detail({ctx: owner, params}: PluginViewProps) {
    const {trackId} = params as {trackId: string};
    useLayoutEffect(() => {
      events.push('mount ' + trackId);
      return () => {
        events.push('unmount ' + trackId);
      };
    }, [trackId]);
    return createElement('Text', {testID: trackId}, owner.pluginId + '/' + trackId);
  }
  const owner = ctx.extend({pluginId: 'source-page'}).inject(['ui'], (scope) => {
    scope.ui.registerPage({id: 'detail', title: '详情', location: 'hidden', component: Detail});
  });
  await owner;
  ctx.ui.navigate('detail', {trackId: 'first'});
  ctx.ui.navigate('detail', {trackId: 'second'});
  const mounted = ctx.ui.stack();
  const views = (stack: readonly PageInstance[]) =>
    stack.map((instance) => (
      <PluginView key={instance.key} entry={instance.page} params={instance.params} />
    ));
  let tree: renderer.ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = renderer.create(<>{views(mounted)}</>);
    });
    expect(tree!.root.findByProps({testID: 'first'}).props.children).toBe('source-page/first');
    expect(tree!.root.findByProps({testID: 'second'}).props.children).toBe('source-page/second');
    let stopped = false;
    const stopping = owner.dispose().then(() => {
      stopped = true;
      events.push('disposed');
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ctx.ui.stack().map(({page}) => page.id)).toEqual(['home']);
    expect(ctx.ui.syncStack(mounted.map(({key}) => key))).toBe(false);
    expect(stopped).toBe(false);
    await act(async () => {
      tree!.update(<>{views(mounted.slice(0, 2))}</>);
    });
    expect(stopped).toBe(false);
    await act(async () => {
      tree!.update(<>{views(ctx.ui.stack())}</>);
    });
    await stopping;
    expect(events).toEqual([
      'mount first',
      'mount second',
      'unmount second',
      'unmount first',
      'disposed',
    ]);
  } finally {
    if (tree) await act(async () => tree!.unmount());
    await ctx.fiber.dispose();
  }
});
