// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, test} from '@jest/globals';
import {Context} from 'cordis';
import type {PluginRecord} from '@openrewind/core';
import {PluginRuntime, type PackageStore} from './PluginRuntime';
import {evaluatePlugin} from './evaluate';
import * as uiPlugin from '../../plugins/ui';

function record(id: string, code: string): PluginRecord {
  return {
    manifest: {id, name: id, version: '1.0.0', apiVersion: 1},
    enabled: true,
    code,
    config: {},
  };
}
function memoryStore(initial: PluginRecord[]): PackageStore {
  let records = initial;
  return {
    catalog: async () => initial.map(({manifest}) => manifest),
    installBundled: async () => {
      throw new Error('本用例不安装内置插件');
    },
    list: async () => records,
    pick: async () => null,
    install: async () => {
      throw new Error('本用例不安装文件');
    },
    setEnabled: async (id, enabled) => {
      records = records.map((entry) => (entry.manifest.id === id ? {...entry, enabled} : entry));
    },
    setConfig: async (id, config) => {
      records = records.map((entry) => (entry.manifest.id === id ? {...entry, config} : entry));
    },
    uninstall: async (id) => {
      records = records.filter((entry) => entry.manifest.id !== id);
    },
    restoreDefaults: async () => {
      records = initial;
    },
  };
}

test('独立工厂使用同一共享模块，拒绝未提供依赖和缺失入口', () => {
  const shared = {identity: {}};
  const plugin = evaluatePlugin("const shared = require('shared'); exports.apply = () => shared;", {
    shared,
  });
  expect((plugin as {apply(): unknown}).apply()).toBe(shared);
  expect(() => evaluatePlugin("require('private-host-file')", {})).toThrow('未提供');
  expect(() => evaluatePlugin('exports.manifest = {}', {})).toThrow('apply');
});

test('服务依赖驱动消费者启停，停用提供方不删除消费者配置', async () => {
  const events: string[] = [];
  const store = memoryStore([
    record(
      'consumer',
      "exports.inject=['test']; exports.apply=(ctx, config)=>{ require('events').push('start'); return ()=>require('events').push('stop'); };",
    ),
    record('provider', "exports.apply=ctx=>{ ctx.provide('test', {}); };"),
  ]);
  const runtime = new PluginRuntime(store, {events});
  await runtime.start();
  expect(events).toEqual(['start']);
  await runtime.setEnabled('provider', false);
  expect(events).toEqual(['start', 'stop']);
  expect(runtime.snapshot().find(({manifest}) => manifest.id === 'consumer')?.state).toBe(
    'waiting',
  );
  await runtime.setEnabled('provider', true);
  expect(events).toEqual(['start', 'stop', 'start']);
  await runtime.dispose();
  expect(events).toEqual(['start', 'stop', 'start', 'stop']);
});

test('坏插件不阻止独立插件加载，错误可归属到插件', async () => {
  const runtime = new PluginRuntime(
    memoryStore([record('broken', 'exports.value=1'), record('working', 'exports.apply=()=>{}')]),
    {},
  );
  await runtime.start();
  expect(runtime.snapshot().map(({state}) => state)).toEqual(['failed', 'active']);
  expect(runtime.snapshot()[0].error).toContain('apply');
  await runtime.dispose();
});

test('撤回页面移除导航记录并等待实际挂载实例解除', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  const page = ctx.extend({pluginId: 'page'}).inject(['ui'], (owner) => {
    owner.ui.registerPage({id: 'page', title: '页面', component: () => null});
  });
  await page;
  const entry = ctx.ui.pages()[0];
  expect(entry.ctx.pluginId).toBe('page');
  const unmount = ctx.ui.attach(entry);
  ctx.ui.navigate('page');
  let completed = false;
  const stopping = page.dispose().then(() => {
    completed = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(ctx.ui.pages()).toEqual([]);
  expect(ctx.ui.currentPage).toBeUndefined();
  expect(completed).toBe(false);
  unmount();
  await stopping;
  expect(completed).toBe(true);
  await ctx.fiber.dispose();
});

test('插槽拥有者与贡献者同时退出共享同一个卸载确认', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  const owner = ctx.inject(['ui'], (scope) => {
    scope.ui.declareSlot('test');
  });
  const contributor = ctx.inject(['ui'], (scope) => {
    scope.ui.registerSlot('test', {id: 'contribution', component: () => null});
  });
  await Promise.all([owner, contributor]);
  const unmount = ctx.ui.attach(ctx.ui.entries('test')[0]);
  const stopping = Promise.all([owner.dispose(), contributor.dispose()]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(ctx.ui.entries('test')).toEqual([]);
  unmount();
  await stopping;
  await ctx.fiber.dispose();
});

test('页面顺序由贡献声明决定，首次导航可以返回默认页', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin);
  await ctx.inject(['ui'], (scope) => {
    scope.ui.registerPage({id: 'settings', title: '设置', order: 100, component: () => null});
    scope.ui.registerPage({id: 'library', title: '音乐库', order: -100, component: () => null});
  });
  expect(ctx.ui.currentPage).toBe('library');
  ctx.ui.navigate('settings');
  expect(ctx.ui.back()).toBe(true);
  expect(ctx.ui.currentPage).toBe('library');
  await ctx.fiber.dispose();
});
