// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context} from '@openrewind/core';
import {createElement} from 'react';
import renderer, {act} from 'react-test-renderer';
import {useOptionalService} from './useOptionalService';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

test('页面挂载后只在 Cordis 服务变更时重新读取句柄', async () => {
  const ctx = new Context().extend({pluginId: 'test'});
  const snapshots: boolean[] = [];
  function Page() {
    const local = useOptionalService(ctx, 'localMedia');
    snapshots.push(Boolean(local));
    return createElement('Page', {available: Boolean(local)});
  }
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Page />);
  });
  expect(snapshots.at(-1)).toBe(false);
  const scope = ctx.use({
    apply(owner: Context) {
      owner.provide('localMedia', {
        artwork: async () => 'content://media/1',
        remove: async () => false,
      });
    },
  });
  await act(async () => {
    await scope.await();
  });
  expect(snapshots.at(-1)).toBe(true);
  await act(async () => {
    await scope.dispose();
  });
  expect(snapshots.at(-1)).toBe(false);
  await act(async () => {
    tree.unmount();
  });
});
