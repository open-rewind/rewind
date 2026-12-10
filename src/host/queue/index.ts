// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import type {
  Queue,
  QueueContext,
  QueueEntry,
  QueueRestore,
  QueueSnapshot,
  RepeatMode,
  Track,
} from '@openrewind/music';

function shuffled(ids: readonly string[]) {
  const order = [...ids];
  for (let index = order.length - 1; index > 0; index--) {
    const target = Math.floor(Math.random() * (index + 1));
    [order[index], order[target]] = [order[target], order[index]];
  }
  return order;
}

function insertAfter(order: readonly string[], current: string | null, inserts: readonly string[]) {
  const pending = new Set(inserts);
  const result = order.filter((id) => !pending.has(id));
  result.splice(result.indexOf(current ?? '') + 1, 0, ...inserts);
  return result;
}

export function upcomingEntries({entries, currentId, order, upNext, repeat}: QueueSnapshot) {
  const current = order.indexOf(currentId ?? '');
  const rotated = order.slice(current + 1);
  if (repeat === 'all' && current > 0) rotated.push(...order.slice(0, current));
  const contextIds = new Set(entries.filter(({inserted}) => !inserted).map(({entryId}) => entryId));
  return {upNext, context: rotated.filter((id) => contextIds.has(id))};
}

export function adjacentEntry(snapshot: QueueSnapshot, direction: number) {
  const {entries, order, currentId, upNext, repeat} = snapshot;
  const index = order.indexOf(currentId ?? '');
  if (index < 0) return;
  if (direction > 0 && upNext.length) return upNext[0];
  const eligible = new Set(
    entries.filter(({inserted}) => direction < 0 || !inserted).map(({entryId}) => entryId),
  );
  const pending = new Set(upNext);
  for (let step = 1; step <= order.length; step++) {
    const target = index + direction * step;
    if ((target < 0 || target >= order.length) && repeat !== 'all') break;
    const candidate = order[(target + order.length) % order.length];
    if (eligible.has(candidate) && !pending.has(candidate)) return candidate;
  }
}

class PlaybackQueue extends Service implements Queue {
  private readonly state: {snapshot: QueueSnapshot; sequence: number} = {
    snapshot: {entries: [], currentId: null, shuffle: false, repeat: 'all', order: [], upNext: []},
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

  replace(tracks: readonly Track[], startIndex = 0, options: QueueContext = {}) {
    if (
      !Number.isInteger(startIndex) ||
      startIndex < 0 ||
      (tracks.length && startIndex >= tracks.length)
    )
      throw new Error('播放起始位置无效');
    const entries = this.entries(tracks);
    const ids = entries.map(({entryId}) => entryId);
    const currentId = entries[startIndex]?.entryId ?? null;
    const {shuffle = this.snapshot().shuffle, contextTitle} = options;
    this.commit({
      ...this.snapshot(),
      entries,
      currentId,
      shuffle,
      contextTitle,
      upNext: [],
      order:
        shuffle && currentId ? [currentId, ...shuffled(ids.filter((id) => id !== currentId))] : ids,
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
    if (snapshot.currentId === null) {
      this.replace(tracks);
      return;
    }
    const additions = this.entries(tracks).map((entry) => ({...entry, inserted: true}));
    const entries = [...snapshot.entries];
    entries.splice(
      entries.findIndex(({entryId}) => entryId === snapshot.currentId) + 1,
      0,
      ...additions,
    );
    const upNext = [...additions.map(({entryId}) => entryId), ...snapshot.upNext];
    this.commit({
      ...snapshot,
      entries,
      upNext,
      order: insertAfter([...snapshot.order, ...upNext], snapshot.currentId, upNext),
    });
  }

  clear() {
    this.replace([]);
  }

  clearUpcoming() {
    const snapshot = this.snapshot();
    if (!snapshot.upNext.length) return;
    const pending = new Set(snapshot.upNext);
    this.commit({
      ...snapshot,
      entries: snapshot.entries.filter(({entryId}) => !pending.has(entryId)),
      order: snapshot.order.filter((id) => !pending.has(id)),
      upNext: [],
    });
  }

  setShuffle(shuffle: boolean) {
    const snapshot = this.snapshot();
    if (snapshot.shuffle === shuffle) return;
    const ids = snapshot.entries.map(({entryId}) => entryId);
    const current = snapshot.currentId;
    const order =
      shuffle && current ? [current, ...shuffled(ids.filter((id) => id !== current))] : ids;
    this.commit({...snapshot, shuffle, order: insertAfter(order, current, snapshot.upNext)});
  }

  setRepeat(repeat: RepeatMode) {
    if (!['off', 'all', 'one'].includes(repeat)) throw new Error('循环模式无效');
    const snapshot = this.snapshot();
    if (snapshot.repeat !== repeat) this.commit({...snapshot, repeat});
  }

  restore(saved: QueueRestore) {
    const {tracks, index, shuffle, repeat, order, inserted = [], upNext = [], contextTitle} = saved;
    if (!Number.isInteger(index) || index < 0 || (tracks.length && index >= tracks.length))
      throw new Error('恢复队列位置无效');
    if (typeof shuffle !== 'boolean' || !['off', 'all', 'one'].includes(repeat))
      throw new Error('播放模式无效');
    if (
      order &&
      (order.length !== tracks.length ||
        new Set(order).size !== tracks.length ||
        order.some((item) => !Number.isInteger(item) || item < 0 || item >= tracks.length))
    )
      throw new Error('恢复播放顺序无效');
    if (
      inserted.some((item) => !Number.isInteger(item) || item < 0 || item >= tracks.length) ||
      new Set(upNext).size !== upNext.length ||
      upNext.some((item) => item === index || !inserted.includes(item))
    )
      throw new Error('恢复插播队列无效');
    const insertedIndices = new Set(inserted);
    const entries = this.entries(tracks).map((entry, position) =>
      insertedIndices.has(position) ? {...entry, inserted: true} : entry,
    );
    const ids = entries.map(({entryId}) => entryId);
    const currentId = ids[index] ?? null;
    const priority = upNext.map((item) => ids[item]);
    this.commit({
      entries,
      currentId,
      shuffle,
      repeat,
      contextTitle,
      upNext: priority,
      order: insertAfter(order ? order.map((item) => ids[item]) : ids, currentId, priority),
    });
  }

  select(entryId: string) {
    const snapshot = this.snapshot();
    if (!snapshot.entries.some((entry) => entry.entryId === entryId))
      throw new Error('队列项不存在');
    if (snapshot.currentId === entryId) return;
    const upNext = snapshot.upNext.filter((id) => id !== entryId);
    this.commit({
      ...snapshot,
      currentId: entryId,
      upNext,
      order: insertAfter(snapshot.order, entryId, upNext),
    });
  }

  replaceEntry(entryId: string, track: Track) {
    const snapshot = this.snapshot();
    if (!snapshot.entries.some((entry) => entry.entryId === entryId))
      throw new Error('队列项不存在');
    const replacement = String(++this.state.sequence);
    const replace = (id: string) => (id === entryId ? replacement : id);
    this.commit({
      ...snapshot,
      currentId: snapshot.currentId === entryId ? replacement : snapshot.currentId,
      entries: snapshot.entries.map((entry) =>
        entry.entryId === entryId ? {...entry, entryId: replacement, track} : entry,
      ),
      order: snapshot.order.map(replace),
      upNext: snapshot.upNext.map(replace),
    });
  }

  remove(entryId: string) {
    const snapshot = this.snapshot();
    const index = snapshot.entries.findIndex((entry) => entry.entryId === entryId);
    if (index < 0) return;
    const entries = snapshot.entries.filter((entry) => entry.entryId !== entryId);
    const ordered = snapshot.order.filter((id) => id !== entryId);
    const position = snapshot.order.indexOf(entryId);
    const currentId =
      snapshot.currentId === entryId
        ? (ordered[position] ?? ordered[position - 1] ?? null)
        : snapshot.currentId;
    const upNext = snapshot.upNext.filter((id) => id !== entryId && id !== currentId);
    this.commit({
      ...snapshot,
      entries,
      currentId,
      upNext,
      order: insertAfter(ordered, currentId, upNext),
    });
  }

  moveUpcoming(entryId: string, target: 'earlier' | 'later' | {toEntryId: string}) {
    const snapshot = this.snapshot();
    const {currentId, entries, shuffle, order} = snapshot;
    if (!currentId || currentId === entryId) return;
    const segments = upcomingEntries(snapshot);
    const priority = segments.upNext.includes(entryId);
    const upcoming = [...(priority ? segments.upNext : segments.context)];
    const current = order.indexOf(currentId);
    const segment = new Set(upcoming);
    const from = upcoming.indexOf(entryId);
    const to =
      typeof target === 'object'
        ? upcoming.indexOf(target.toEntryId)
        : from + (target === 'earlier' ? -1 : 1);
    if (from < 0 || to < 0 || to >= upcoming.length || from === to) return;
    upcoming.splice(from, 1);
    upcoming.splice(to, 0, entryId);
    if (priority) {
      this.commit({...snapshot, upNext: upcoming, order: insertAfter(order, currentId, upcoming)});
      return;
    }
    const wrap = order.slice(current + 1).filter((id) => segment.has(id)).length;
    const positions = [...upcoming.slice(wrap), ...upcoming.slice(0, wrap)];
    let next = 0;
    const reordered = order.map((id) => (segment.has(id) ? positions[next++] : id));
    if (shuffle) {
      this.commit({...snapshot, order: reordered});
    } else {
      const byId = new Map(entries.map((entry) => [entry.entryId, entry]));
      this.commit({...snapshot, entries: reordered.map((id) => byId.get(id)!), order: reordered});
    }
  }

  private step(direction: number) {
    const candidate = adjacentEntry(this.snapshot(), direction);
    if (!candidate) return false;
    this.select(candidate);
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
