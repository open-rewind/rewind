// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {Track, TrackRef} from '@openrewind/music';
import {LibraryCollections, type LibraryCollection} from './collections';

export interface LibraryEntry {
  readonly track: Track;
  readonly liked: boolean;
  readonly addedAt?: number;
  readonly offlineFile?: string;
}
export const trackKey = ({sourceId, trackId}: TrackRef) => JSON.stringify([sourceId, trackId]);

export class MusicLibrary {
  private entries: Map<string, LibraryEntry>;
  private value: readonly LibraryEntry[];
  private listeners = new Set<() => void>();
  private pending = Promise.resolve();
  private closed = false;

  constructor(
    initial: readonly LibraryEntry[],
    private persist: (entries: readonly LibraryEntry[]) => Promise<void>,
  ) {
    this.value = initial;
    this.entries = new Map(initial.map((entry) => [trackKey(entry.track.ref), entry]));
  }
  snapshot = () => this.value;
  entry = (ref: TrackRef) => this.entries.get(trackKey(ref));
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(tracks: readonly Track[], change: (entry: LibraryEntry) => LibraryEntry) {
    if (this.closed) return Promise.reject(new Error('资料库已关闭'));
    const write = this.pending.then(async () => {
      let entries: Map<string, LibraryEntry> | undefined;
      for (const track of tracks) {
        const key = trackKey(track.ref);
        const previous = (entries ?? this.entries).get(key);
        const next = change(previous ?? {track, liked: false});
        const keep = next.liked || next.addedAt !== undefined || next.offlineFile !== undefined;
        if (previous === next || (!previous && !keep)) continue;
        entries ??= new Map(this.entries);
        if (keep) entries.set(key, next);
        else entries.delete(key);
      }
      if (!entries) return;
      const value = Array.from(entries.values());
      await this.persist(value);
      this.entries = entries;
      this.value = value;
      for (const listener of this.listeners) listener();
    });
    this.pending = write.catch(() => {});
    return write;
  }
  setLiked(track: Track, liked: boolean, addToLibrary = false) {
    return this.update([track], (entry) => {
      if (liked && addToLibrary && entry.addedAt === undefined)
        return {...entry, liked, addedAt: Date.now()};
      return entry.liked === liked ? entry : {...entry, liked};
    });
  }
  setAdded(track: Track | readonly Track[], added: boolean) {
    return this.update('ref' in track ? [track] : track, (entry) =>
      (entry.addedAt !== undefined) === added
        ? entry
        : {...entry, addedAt: added ? Date.now() : undefined},
    );
  }
  setOfflineFile(track: Track, offlineFile?: string) {
    return this.update([track], (entry) =>
      entry.offlineFile === offlineFile ? entry : {...entry, offlineFile},
    );
  }
  async close() {
    this.closed = true;
    await this.pending;
    this.listeners.clear();
  }
}
declare module 'cordis' {
  interface Context {
    musicLibrary: MusicLibrary;
    libraryCollections: LibraryCollections;
  }
}

export const name = 'org.openrewind.music-library';
export const inject = ['storage'];
export async function apply(ctx: Context) {
  const [entries, saved] = await Promise.all([
    ctx.storage.get<LibraryEntry[]>('tracks', []),
    ctx.storage.get<LibraryCollection[]>('collections', []),
  ]);
  const library = new MusicLibrary(entries, (value) => ctx.storage.set('tracks', value));
  const collections = new LibraryCollections(saved, (value) =>
    ctx.storage.set('collections', value),
  );
  ctx.provide('musicLibrary', library);
  ctx.provide('libraryCollections', collections);
  ctx.effect(() => async () => {
    await Promise.all([library.close(), collections.close()]);
  });
}
