// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {QQMusicCatalog} from '@openrewind/music';
import {officialCatalog} from '../officialCatalog';
import {getContext, getConsumerSignal} from '../../../rewind-ui/runtime';

let binding: {source: QQMusicCatalog; signal: AbortSignal; api: QQMusicCatalog} | undefined;

function current() {
  const catalog = officialCatalog(getContext().sources.get('org.openrewind.qqmusic'));
  if (catalog?.kind !== 'qqmusic') throw new Error('QQ 音乐音源未启用');
  const signal = getConsumerSignal();
  if (binding?.source !== catalog.api || binding.signal !== signal)
    binding = {source: catalog.api, signal, api: catalog.api.withSignal(signal)};
  return binding.api;
}
const qqmusic = new Proxy({} as QQMusicCatalog, {
  get(_target, property) {
    const api = current();
    const value: unknown = Reflect.get(api, property);
    if (typeof value !== 'function') return value;
    return (...args: unknown[]) => {
      return Reflect.apply(value, api, args);
    };
  },
});
export default qqmusic;
