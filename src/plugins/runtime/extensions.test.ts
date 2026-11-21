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
  const disposal = runtime.reconcile([upgrade]);
  expect(first.isCurrent()).toBe(false);
  expect(runtime.open(upgrade).isCurrent()).toBe(true);
  await disposal;
  expect(first.signal.aborted).toBe(true);
  await runtime.reconcile([]);
});
