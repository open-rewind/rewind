// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Context, Service} from '@openrewind/core';
import type {
  HistoryEntry,
  ListeningHistory,
  PlaybackCheckpoint,
  PlaybackMode,
  QueueSnapshot,
  Track,
  TrackRef,
} from '@openrewind/music';

interface SavedHistory extends PlaybackMode {
  entries: readonly HistoryEntry[];
  checkpoint: PlaybackCheckpoint | null;
}
const key = (ref: TrackRef) => JSON.stringify([ref.sourceId, ref.trackId]);

class HistoryService extends Service implements ListeningHistory {
  private readonly state: SavedHistory & {
    pending: Promise<void>;
    timer?: ReturnType<typeof setTimeout>;
    lastEntry?: string;
    restoring: boolean;
    queueSnapshot?: QueueSnapshot;
  };
  private readonly listeners = new Set<() => void>();
  private readonly services: Pick<Context, 'queue' | 'playback' | 'storage'>;

  constructor(ctx: Context, saved: SavedHistory) {
    super(ctx, 'history');
    this.services = {queue: ctx.queue, playback: ctx.playback, storage: ctx.storage};
    this.state = {...saved, pending: Promise.resolve(), restoring: false};
    if (!ctx.queue.snapshot().entries.length) {
      ctx.queue.setShuffle(saved.shuffle);
      ctx.queue.setRepeat(saved.repeat);
    }
    ctx.queue.subscribe(() => {
      if (this.state.restoring) return;
      this.capture();
      void this.persist().catch((error) => ctx.logger.error('保存播放队列失败', error));
    });
    ctx.playback.subscribe(() => {
      if (this.state.restoring) return;
      const snapshot = this.services.playback.snapshot();
      this.capture();
      if (snapshot.status === 'playing' && snapshot.entry?.entryId !== this.state.lastEntry) {
        this.state.lastEntry = snapshot.entry?.entryId;
        if (snapshot.entry)
          void this.record(snapshot.entry.track).catch((error) =>
            ctx.logger.error('保存最近播放失败', error),
          );
      }
      if (snapshot.status !== 'playing') {
        clearTimeout(this.state.timer);
        this.state.timer = undefined;
        void this.persist().catch((error) => ctx.logger.error('保存播放进度失败', error));
      } else if (!this.state.timer)
        this.state.timer = setTimeout(() => {
          this.state.timer = undefined;
          void this.persist().catch((error) => ctx.logger.error('保存播放进度失败', error));
        }, 5000);
    });
    ctx.effect(() => async () => {
      clearTimeout(this.state.timer);
      this.state.timer = undefined;
      await this.persist();
    });
  }

  snapshot() {
    return this.state.entries;
  }
  checkpoint() {
    return this.state.checkpoint;
  }
  subscribe(listener: () => void) {
    return this.ctx.effect(() => {
      this.listeners.add(listener);
      return () => {
        this.listeners.delete(listener);
      };
    });
  }
  private changed() {
    for (const listener of this.listeners) listener();
  }
  private persist() {
    const value: SavedHistory = {
      entries: this.state.entries,
      checkpoint: this.state.checkpoint,
      shuffle: this.state.shuffle,
      repeat: this.state.repeat,
    };
    const pending = this.state.pending.then(() =>
      this.services.storage.set('queue-history', value),
    );
    this.state.pending = pending.catch(() => undefined);
    return pending;
  }
  private capture(positionMs = this.services.playback.snapshot().positionMs) {
    const queue = this.services.queue.snapshot();
    if (this.state.queueSnapshot === queue) {
      if (this.state.checkpoint) this.state.checkpoint = {...this.state.checkpoint, positionMs};
      return;
    }
    this.state.queueSnapshot = queue;
    Object.assign(this.state, {shuffle: queue.shuffle, repeat: queue.repeat});
    const index = queue.entries.findIndex(({entryId}) => entryId === queue.currentId);
    const indices = new Map(queue.entries.map(({entryId}, entryIndex) => [entryId, entryIndex]));
    this.state.checkpoint =
      index < 0
        ? null
        : {
            tracks: queue.entries.map(({track}) => track),
            index,
            shuffle: queue.shuffle,
            repeat: queue.repeat,
            contextTitle: queue.contextTitle,
            order: queue.order.map((id) => indices.get(id)!),
            upNext: queue.upNext.map((id) => indices.get(id)!),
            inserted: queue.entries.flatMap((entry, index) => (entry.inserted ? [index] : [])),
            positionMs,
          };
  }
  record(track: Track) {
    const identity = key(track.ref);
    this.state.entries = [
      {track, playedAt: Date.now(), contextTitle: this.services.queue.snapshot().contextTitle},
      ...this.state.entries.filter((entry) => key(entry.track.ref) !== identity),
    ];
    this.changed();
    return this.persist();
  }
  remove(refs: readonly TrackRef[]) {
    const identities = new Set(refs.map(key));
    this.state.entries = this.state.entries.filter(({track}) => !identities.has(key(track.ref)));
    this.changed();
    return this.persist();
  }
  clear() {
    this.state.entries = [];
    this.changed();
    return this.persist();
  }
  last(sourceId: string) {
    return this.state.entries.find(({track}) => track.ref.sourceId === sourceId)?.track;
  }
  saveProgress(positionMs?: number) {
    if (positionMs !== undefined && (!Number.isFinite(positionMs) || positionMs < 0))
      throw new Error('播放位置无效');
    clearTimeout(this.state.timer);
    this.state.timer = undefined;
    this.capture(positionMs);
    return this.persist();
  }
  async restore() {
    const saved = this.state.checkpoint;
    if (!saved || this.services.queue.snapshot().entries.length) return;
    this.state.restoring = true;
    try {
      this.services.queue.restore(saved);
    } finally {
      this.state.restoring = false;
    }
    await this.services.playback.prepare(saved.positionMs);
  }
}

export const name = 'org.openrewind.history';
export const inject = ['storage', 'queue', 'playback'];
export async function apply(ctx: Context) {
  const saved = await ctx.storage.get<SavedHistory>('queue-history', {
    entries: [],
    checkpoint: null,
    shuffle: false,
    repeat: 'all',
  });
  new HistoryService(ctx, saved);
}
