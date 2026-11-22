// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import type {Queue, QueueEntry, QueueSnapshot, Track} from '@openrewind/music';

class PlaybackQueue extends Service implements Queue {
  private readonly state: {snapshot: QueueSnapshot; sequence: number} = {
    snapshot: {entries: [], currentId: null},
    sequence: 0,
  };
  private readonly listeners = new Set<() => void>();

  constructor(ctx: Context) {
    super(ctx, 'queue');
  }

  snapshot() {
    return this.state.snapshot;
  }

  subscribe(listener: () => void) {
    return this.ctx.effect(() => {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    });
  }

  private commit(snapshot: QueueSnapshot) {
    this.state.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }

  private entries(tracks: readonly Track[]): QueueEntry[] {
    return tracks.map((track) => ({entryId: String(++this.state.sequence), track}));
  }

  replace(tracks: readonly Track[], startIndex = 0) {
    if (
      !Number.isInteger(startIndex) ||
      startIndex < 0 ||
      (tracks.length && startIndex >= tracks.length)
    )
      throw new Error('播放起始位置无效');
    const entries = this.entries(tracks);
    this.commit({entries, currentId: entries[startIndex]?.entryId ?? null});
  }

  append(tracks: readonly Track[]) {
    if (!tracks.length) return;
    const {entries, currentId} = this.snapshot();
    const additions = this.entries(tracks);
    this.commit({
      entries: [...entries, ...additions],
      currentId: currentId ?? additions[0].entryId,
    });
  }

  select(entryId: string) {
    const snapshot = this.snapshot();
    if (!snapshot.entries.some((entry) => entry.entryId === entryId))
      throw new Error('队列项不存在');
    if (snapshot.currentId !== entryId) this.commit({...snapshot, currentId: entryId});
  }

  remove(entryId: string) {
    const snapshot = this.snapshot();
    const index = snapshot.entries.findIndex((entry) => entry.entryId === entryId);
    if (index < 0) return;
    const entries = snapshot.entries.filter((entry) => entry.entryId !== entryId);
    const currentId =
      snapshot.currentId === entryId
        ? ((entries[index] ?? entries[index - 1])?.entryId ?? null)
        : snapshot.currentId;
    this.commit({entries, currentId});
  }

  private step(direction: number) {
    const {entries, currentId} = this.snapshot();
    const index = entries.findIndex((entry) => entry.entryId === currentId);
    const entry = entries[index + direction];
    if (index < 0 || !entry) return false;
    this.select(entry.entryId);
    return true;
  }

  next() {
    return this.step(1);
  }
  previous() {
    return this.step(-1);
  }
}

export const manifest = {
  id: 'org.openrewind.queue',
  name: '播放队列',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const name = manifest.id;
export function apply(ctx: Context) {
  new PlaybackQueue(ctx);
}
