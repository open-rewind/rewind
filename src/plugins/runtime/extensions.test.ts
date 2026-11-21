// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, test} from '@jest/globals';
import type {ExtensionManifest} from '../../../packages/plugin-sdk';
import {ExtensionRuntime} from './extensions';

const station = {
  id: 'test.station',
  version: '1.0.0',
  name: 'Station',
  role: 'extension',
  apiVersion: 2,
  permissions: {mediaHosts: []},
  pages: [{id: 'stations', title: 'Stations'}],
} as const satisfies ExtensionManifest;

test('关闭页面只取消当前实例，卸载取消该扩展的其余实例', async () => {
  const runtime = new ExtensionRuntime();
  const other = {...station, id: 'test.other'};
  await runtime.reconcile([station, other]);
  const first = runtime.open(station);
  const second = runtime.open(station);
  const independent = runtime.open(other);
  await first.close();
  expect(first.signal.aborted).toBe(true);
  expect(second.isCurrent()).toBe(true);
  await runtime.reconcile([other]);
  expect(second.signal.aborted).toBe(true);
  expect(independent.isCurrent()).toBe(true);
  expect(() => runtime.open(station)).toThrow('页面扩展已改变');
  await runtime.reconcile([]);
});

test('升级撤销旧作用域，迟到结果无法进入同 ID 的新版页面', async () => {
  const runtime = new ExtensionRuntime();
  await runtime.reconcile([station]);
  const first = runtime.open(station);
  const upgrade = {...station, version: '1.0.1'};
  await runtime.reconcile([upgrade]);
  expect(first.isCurrent()).toBe(false);
  expect(runtime.open(upgrade).isCurrent()).toBe(true);
  expect(first.signal.aborted).toBe(true);
  await runtime.reconcile([]);
});

test('可选插槽按拥有者注册并撤销，重新加载后恢复一个动作', async () => {
  const runtime = new ExtensionRuntime();
  const target = {pluginId: station.id, pageId: 'stations', slotId: 'station-actions'};
  const owner = {...station, pages: [{...station.pages[0], slots: [target.slotId]}]};
  const action = {id: 'remember', title: 'Remember', target};
  const contributor = {...station, id: 'test.contributor', contributes: [action]};
  await runtime.reconcile([contributor]);
  expect(runtime.actions(target)).toEqual([]);
  await runtime.reconcile([contributor, owner]);
  const [first] = runtime.actions(target);
  expect(first?.action).toEqual(action);
  const ownPage = runtime.open(contributor);
  await runtime.reconcile([contributor]);
  expect(first?.signal.aborted).toBe(true);
  expect(ownPage.isCurrent()).toBe(true);
  expect(runtime.actions(target)).toEqual([]);
  await runtime.reconcile([owner, contributor]);
  expect(runtime.actions(target)).toHaveLength(1);
  await runtime.reconcile([owner]);
  expect(runtime.actions(target)).toEqual([]);
  await runtime.reconcile([]);
});

test('可选动作在相反加载顺序下按同一标识排序', async () => {
  const target = {pluginId: station.id, pageId: 'stations', slotId: 'station-actions'};
  const owner = {...station, pages: [{...station.pages[0], slots: [target.slotId]}]};
  const contributor = (id: string) => ({
    ...station,
    id,
    contributes: [{id: 'open', title: id, target}],
  });
  const alpha = contributor('test.alpha');
  const beta = contributor('test.beta');
  for (const order of [
    [owner, beta, alpha],
    [alpha, beta, owner],
  ]) {
    const runtime = new ExtensionRuntime();
    await runtime.reconcile(order);
    expect(runtime.actions(target).map(({manifest}) => manifest.id)).toEqual([alpha.id, beta.id]);
    await runtime.reconcile([]);
  }
});

test('注册过程中撤回拥有者时没有残留作用域或插槽动作', async () => {
  const runtime = new ExtensionRuntime();
  const target = {pluginId: station.id, pageId: 'stations', slotId: 'station-actions'};
  const owner = {...station, pages: [{...station.pages[0], slots: [target.slotId]}]};
  const contributor = {
    ...station,
    id: 'test.notes',
    contributes: [{id: 'remember', title: 'Remember', target}],
  };
  const registering = runtime.reconcile([owner, contributor]);
  const removing = runtime.withdraw([owner.id]);
  await Promise.all([registering, removing]);
  expect(runtime.manifest(owner.id)).toBeUndefined();
  expect(runtime.actions(target)).toEqual([]);
  expect(runtime.open(contributor).isCurrent()).toBe(true);
  await runtime.reconcile([contributor, owner]);
  expect(runtime.actions(target)).toHaveLength(1);
  await runtime.reconcile([]);
});
