// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {CollectionKind, EntityRef, SavedCollection} from '@openrewind/music';

export interface LibraryCollection extends Omit<SavedCollection, 'page'>, EntityRef {
  readonly kind: CollectionKind | 'playlist';
}

export class LibraryCollections {
  private listeners = new Set<() => void>();
  private pending = Promise.resolve();
  private closed = false;

  constructor(
    private items: readonly LibraryCollection[],
    private persist: (items: readonly LibraryCollection[]) => Promise<void>,
  ) {}

  snapshot = () => this.items;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  has(kind: LibraryCollection['kind'], ref: EntityRef) {
    return this.items.some(
      (item) => item.kind === kind && item.sourceId === ref.sourceId && item.id === ref.id,
    );
  }

  set(item: LibraryCollection, saved: boolean) {
    if (this.closed) return Promise.reject(new Error('资料库已关闭'));
    const write = this.pending.then(async () => {
      if (this.has(item.kind, item) === saved) return;
      const items = saved
        ? [item, ...this.items]
        : this.items.filter(
            (entry) =>
              entry.kind !== item.kind || entry.sourceId !== item.sourceId || entry.id !== item.id,
          );
      await this.persist(items);
      this.items = items;
      for (const listener of this.listeners) listener();
    });
    this.pending = write.catch(() => {});
    return write;
  }

  async close() {
    this.closed = true;
    await this.pending;
    this.listeners.clear();
  }
}
