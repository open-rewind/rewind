// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import type {
  PlayMode,
  Queue,
  QueueEntry,
  QueueRestore,
  QueueSnapshot,
  Track,
} from '@openrewind/music';

function shuffle(ids: readonly string[]) {
  const order = [...ids];
  for (let index = order.length - 1; index > 0; index--) {
    const target = Math.floor(Math.random() * (index + 1));
    [order[index], order[target]] = [order[target], order[index]];
  }
  return order;
}

class PlaybackQueue extends Service implements Queue {
  private readonly state: {snapshot: QueueSnapshot; sequence: number} = {
    snapshot: {entries: [], currentId: null, mode: 'list', order: []},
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

  replace(tracks: readonly Track[], startIndex = 0, mode = this.snapshot().mode) {
    if (
      !Number.isInteger(startIndex) ||
      startIndex < 0 ||
      (tracks.length && startIndex >= tracks.length)
    )
      throw new Error('播放起始位置无效');
    const entries = this.entries(tracks);
    const ids = entries.map(({entryId}) => entryId);
    this.commit({
      entries,
      currentId: entries[startIndex]?.entryId ?? null,
      mode,
      order: mode === 'random' ? shuffle(ids) : ids,
    });
  }

  append(tracks: readonly Track[]) {
    if (!tracks.length) return;
    const snapshot = this.snapshot();
    const {entries, currentId} = snapshot;
    const additions = this.entries(tracks);
    this.commit({
      ...snapshot,
      entries: [...entries, ...additions],
      currentId: currentId ?? additions[0].entryId,
      order: [...snapshot.order, ...additions.map(({entryId}) => entryId)],
    });
  }

  insertNext(tracks: readonly Track[]) {
    if (!tracks.length) return;
    const snapshot = this.snapshot();
    const additions = this.entries(tracks);
    const entries = [...snapshot.entries];
    entries.splice(
      entries.findIndex(({entryId}) => entryId === snapshot.currentId) + 1,
      0,
      ...additions,
    );
    const order = [...snapshot.order];
    order.splice(
      order.indexOf(snapshot.currentId ?? '') + 1,
      0,
      ...additions.map(({entryId}) => entryId),
    );
    this.commit({
      ...snapshot,
      entries,
      order,
      currentId: snapshot.currentId ?? additions[0].entryId,
    });
  }

  clear() {
    this.replace([]);
  }

  setMode(mode: PlayMode) {
    if (!['list', 'random', 'circulate'].includes(mode)) throw new Error('播放模式无效');
    const snapshot = this.snapshot();
    if (snapshot.mode === mode) return;
    const ids = snapshot.entries.map(({entryId}) => entryId);
    this.commit({...snapshot, mode, order: mode === 'random' ? shuffle(ids) : ids});
  }

  restore(saved: QueueRestore) {
    const {tracks, index, mode, order} = saved;
    if (!Number.isInteger(index) || index < 0 || (tracks.length && index >= tracks.length))
      throw new Error('恢复队列位置无效');
    if (!['list', 'random', 'circulate'].includes(mode)) throw new Error('播放模式无效');
    if (
      order &&
      (order.length !== tracks.length ||
        new Set(order).size !== tracks.length ||
        order.some((item) => !Number.isInteger(item) || item < 0 || item >= tracks.length))
    )
      throw new Error('恢复播放顺序无效');
    const entries = this.entries(tracks);
    const ids = entries.map(({entryId}) => entryId);
    this.commit({
      entries,
      currentId: ids[index] ?? null,
      mode,
      order: mode === 'random' ? (order ? order.map((item) => ids[item]) : shuffle(ids)) : ids,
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
    this.commit({
      ...snapshot,
      entries,
      currentId,
      order: snapshot.order.filter((id) => id !== entryId),
    });
  }

  moveUpcoming(entryId: string, target: 'earlier' | 'later' | {toEntryId: string}) {
    const snapshot = this.snapshot();
    const {currentId, entries, mode, order} = snapshot;
    if (!currentId || currentId === entryId) return;
    const current = order.indexOf(currentId);
    const upcoming = [...order.slice(current + 1), ...order.slice(0, current)];
    const from = upcoming.indexOf(entryId);
    const to =
      typeof target === 'object'
        ? upcoming.indexOf(target.toEntryId)
        : from + (target === 'earlier' ? -1 : 1);
    if (from < 0 || to < 0 || to >= upcoming.length || from === to) return;
    upcoming.splice(from, 1);
    upcoming.splice(to, 0, entryId);
    const wrap = order.length - current - 1;
    const reordered = [...upcoming.slice(wrap), currentId, ...upcoming.slice(0, wrap)];
    if (mode === 'random') {
      this.commit({...snapshot, order: reordered});
    } else {
      const byId = new Map(entries.map((entry) => [entry.entryId, entry]));
      this.commit({...snapshot, entries: reordered.map((id) => byId.get(id)!), order: reordered});
    }
  }

  private step(direction: number) {
    const {order, currentId} = this.snapshot();
    const index = order.indexOf(currentId ?? '');
    if (index < 0 || !order.length) return false;
    this.select(order[(index + direction + order.length) % order.length]);
    return true;
  }

  next() {
    return this.step(1);
  }
  previous() {
    return this.step(-1);
  }
}

export const name = 'org.openrewind.queue';
export function apply(ctx: Context) {
  new PlaybackQueue(ctx);
}
