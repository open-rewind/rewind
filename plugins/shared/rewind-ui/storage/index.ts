// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import Storage from 'react-native-storage';

export let storage: Storage;

export function bindStorage(configured: Storage) {
  const previous = storage;
  storage = configured;
  return () => {
    storage = previous;
  };
}

export async function initializeStorage(ctx: Context) {
  let active = true;
  let writes = Promise.resolve();
  const check = () => {
    if (!active) throw new Error('界面存储已停止');
  };
  const write = (operation: () => Promise<void>) => {
    check();
    const result = writes.then(operation);
    writes = result.catch(() => {});
    return result;
  };
  const backend = {
    async getItem(key: string) {
      check();
      const value = await ctx.storage.get<string | null>(key, null);
      check();
      return value;
    },
    setItem: (key: string, value: string) => write(() => ctx.storage.set(key, value)),
    removeItem: (key: string) => write(() => ctx.storage.delete(key)),
  };
  const configured = new Storage({
    size: 2048,
    storageBackend: backend,
    defaultExpires: null,
    enableCache: false,
  }) as Storage & {_mapPromise: Promise<void>};
  storage = configured;
  await configured._mapPromise;
  return async () => {
    active = false;
    await writes;
  };
}
