// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {NeteaseCatalog} from '@openrewind/music';
import {getContext} from '../../runtime';

function current() {
  const catalog = getContext().sources.get('org.openrewind.netease')?.catalog;
  if (catalog?.kind !== 'netease') throw new Error('网易云音源未启用');
  return catalog.api;
}
const netease = new Proxy({} as NeteaseCatalog, {
  get(_target, property) {
    const value: unknown = Reflect.get(current(), property);
    if (typeof value !== 'function') return value;
    return (...args: unknown[]) => {
      const api = current();
      const method = Reflect.get(api, property) as (...parameters: unknown[]) => unknown;
      return Reflect.apply(method, api, args);
    };
  },
});
export default netease;
