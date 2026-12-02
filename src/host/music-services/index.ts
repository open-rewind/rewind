// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import type {MusicSource, PlaybackBackend, Registry} from '@openrewind/music';
import type {DiscoverySection} from '@openrewind/music/discovery';
import type {CatalogAccount} from '../shared/catalog-ui/accounts';
import {scopeSource} from '../shared/source';

class MusicRegistry<T extends {readonly id: string}> extends Service implements Registry<T> {
  private readonly values = new Map<string, T>();
  private readonly listeners = new Set<() => void>();
  private readonly state: {list: readonly T[]} = {list: []};

  constructor(
    ctx: Context,
    name: string,
    private readonly scope?: (value: T) => {value: T; stop(): void},
  ) {
    super(ctx, name);
  }

  register(value: T) {
    if (this.values.has(value.id)) throw new Error('能力标识重复：' + value.id);
    return this.ctx.effect(() => {
      const scoped = this.scope?.(value);
      this.values.set(value.id, scoped?.value ?? value);
      this.changed();
      return () => {
        scoped?.stop();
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

export const name = 'org.openrewind.music-services';
export function apply(ctx: Context) {
  new MusicRegistry<MusicSource>(ctx, 'sources', scopeSource);
  new MusicRegistry<PlaybackBackend>(ctx, 'backends');
  new MusicRegistry<CatalogAccount>(ctx, 'catalogAccounts');
  new MusicRegistry<DiscoverySection>(ctx, 'discovery');
}
