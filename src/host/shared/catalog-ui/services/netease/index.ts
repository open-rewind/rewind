// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {NeteaseCatalog} from '@openrewind/music';
import {officialCatalog} from '../officialCatalog';
import {getContext, getConsumerSignal} from '../../../rewind-ui/runtime';

let binding: {source: NeteaseCatalog; signal: AbortSignal; api: NeteaseCatalog} | undefined;

function current() {
  const catalog = officialCatalog(getContext().sources.get('org.openrewind.netease'));
  if (catalog?.kind !== 'netease') throw new Error('网易云音源未启用');
  const signal = getConsumerSignal();
  if (binding?.source !== catalog.api || binding.signal !== signal)
    binding = {source: catalog.api, signal, api: catalog.api.withSignal(signal)};
  return binding.api;
}
const netease = new Proxy({} as NeteaseCatalog, {
  get(_target, property) {
    const api = current();
    const value: unknown = Reflect.get(api, property);
    if (typeof value !== 'function') return value;
    return (...args: unknown[]) => {
      return Reflect.apply(value, api, args);
    };
  },
});
export default netease;
