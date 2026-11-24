// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import type {MusicSource, PlaybackBackend, Registry} from '@openrewind/music';
import type {CatalogAccount} from '../shared/catalog-ui/accounts';

class MusicRegistry<T extends {readonly id: string}> extends Service implements Registry<T> {
  private readonly values = new Map<string, T>();
  private readonly listeners = new Set<() => void>();
  private readonly state: {list: readonly T[]} = {list: []};

  register(value: T) {
    if (this.values.has(value.id)) throw new Error('能力标识重复：' + value.id);
    return this.ctx.effect(() => {
      this.values.set(value.id, value);
      this.changed();
      return () => {
        this.values.delete(value.id);
        this.changed();
      };
    });
  }

  private changed() {
    this.state.list = [...this.values.values()].sort((a, b) => a.id.localeCompare(b.id));
    for (const listener of this.listeners) listener();
  }

  list() {
    return this.state.list;
  }

  get(id: string) {
    return this.values.get(id);
  }

  subscribe(listener: () => void) {
    return this.ctx.effect(() => {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    });
  }
}

export const manifest = {
  id: 'org.openrewind.music-services',
  name: '音乐服务',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export function apply(ctx: Context) {
  new MusicRegistry<MusicSource>(ctx, 'sources');
  new MusicRegistry<PlaybackBackend>(ctx, 'backends');
  new MusicRegistry<CatalogAccount>(ctx, 'catalogAccounts');
}
