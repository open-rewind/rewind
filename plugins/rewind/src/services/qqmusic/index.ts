// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {QQMusicCatalog} from '@openrewind/music';
import {getContext} from '../../runtime';

function current() {
  const catalog = getContext().sources.get('org.openrewind.qqmusic')?.catalog;
  if (catalog?.kind !== 'qqmusic') throw new Error('QQ 音乐音源未启用');
  return catalog.api;
}
const qqmusic = new Proxy({} as QQMusicCatalog, {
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
export default qqmusic;
