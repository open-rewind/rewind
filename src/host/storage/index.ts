// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const name = 'org.openrewind.storage';

class Storage extends Service {
  constructor(ctx: Context) {
    super(ctx, 'storage');
  }
  private key(key: string) {
    if (!this.ctx.pluginId) throw new Error('存储调用缺少插件上下文');
    return 'plugin-v1/' + encodeURIComponent(this.ctx.pluginId) + '/' + encodeURIComponent(key);
  }
  async get<T>(key: string, fallback: T): Promise<T> {
    const value = await AsyncStorage.getItem(this.key(key));
    return value === null ? fallback : JSON.parse(value);
  }
  async set(key: string, value: unknown) {
    await AsyncStorage.setItem(this.key(key), JSON.stringify(value));
  }
  async delete(key: string) {
    await AsyncStorage.removeItem(this.key(key));
  }
}
export function apply(ctx: Context) {
  ctx.use(Storage);
}
