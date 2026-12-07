// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicAccount, MusicSource, SourceCollectionFavorite} from '@openrewind/music';
import {emitter} from '../../rewind-ui/events';
import {errorMessage} from '../../rewind-ui/utils/types';

interface FavoriteSnapshot {
  liked?: boolean | null;
  busy?: 'read' | 'write';
  error?: string;
  checkedAt?: number;
  writeRevision?: number;
}

const empty: FavoriteSnapshot = {};
const freshnessMs = 60_000;
const sessions = new WeakMap<MusicSource, AlbumFavoriteSession>();

export function albumFavoritesFor(source: MusicSource, account: MusicAccount) {
  const userId = account.snapshot().loginProfile?.userId;
  const favorite = source.albumDetails?.favorite;
  if (userId == null || !favorite) {
    sessions.delete(source);
    return;
  }
  const existing = sessions.get(source);
  if (existing?.account === account && existing.userId === userId) return existing;
  const session = new AlbumFavoriteSession(source, account, userId, favorite);
  sessions.set(source, session);
  return session;
}

class AlbumFavoriteSession {
  private snapshots = new Map<string, FavoriteSnapshot>();
  private listeners = new Set<() => void>();
  private sequence = 0;

  constructor(
    private source: MusicSource,
    readonly account: MusicAccount,
    readonly userId: string | number,
    private favorite: SourceCollectionFavorite,
  ) {}

  get revision() {
    return this.sequence;
  }

  private get active() {
    return (
      sessions.get(this.source) === this &&
      this.account.snapshot().loginProfile?.userId === this.userId
    );
  }

  snapshot = (id: string) => this.snapshots.get(id) ?? empty;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private publish(id: string, snapshot: FavoriteSnapshot) {
    this.snapshots.set(id, snapshot);
    this.listeners.forEach((listen) => listen());
  }

  rememberPage(items: readonly {id: string}[], revision: number) {
    if (!this.active) return;
    const checkedAt = Date.now();
    let changed = false;
    for (const {id} of items) {
      const state = this.snapshot(id);
      if (state.busy || state.error || (state.writeRevision ?? 0) > revision) continue;
      this.snapshots.set(id, {...state, liked: true, error: undefined, checkedAt});
      changed = true;
    }
    if (changed) this.listeners.forEach((listen) => listen());
  }

  read(id: string, refresh = false) {
    const state = this.snapshot(id);
    if (!refresh && state.checkedAt !== undefined && Date.now() - state.checkedAt < freshnessMs)
      return;
    return this.run(id, 'read', (signal) => this.favorite.has(id, signal));
  }

  toggle(id: string) {
    const state = this.snapshot(id);
    if (typeof state.liked !== 'boolean' || state.error) return;
    const liked = !state.liked;
    return this.run(id, 'write', async (signal) => {
      await this.favorite.set(id, liked, signal);
      return liked;
    });
  }

  private async run(
    id: string,
    busy: NonNullable<FavoriteSnapshot['busy']>,
    operation: (signal: AbortSignal) => Promise<boolean | null>,
  ) {
    const previous = this.snapshot(id);
    if (!this.active || previous.busy) return;
    const request = new AbortController();
    const stop = this.account.subscribe(() => {
      if (this.active) return;
      if (sessions.get(this.source) === this) sessions.delete(this.source);
      request.abort();
    });
    const write = busy === 'write';
    this.publish(id, {...previous, busy, error: undefined});
    try {
      request.signal.throwIfAborted();
      const liked = await operation(request.signal);
      if (request.signal.aborted || !this.active) return;
      this.publish(id, {
        liked,
        checkedAt: Date.now(),
        writeRevision: write ? ++this.sequence : previous.writeRevision,
      });
      if (write && liked !== null) {
        emitter.emit('AlbumCollectionChanged', {
          sourceId: this.source.id,
          accountId: String(this.userId),
          albumId: id,
          liked,
        });
      }
    } catch (error) {
      if (!request.signal.aborted && this.active) {
        this.publish(id, {...previous, error: errorMessage(error)});
      }
    } finally {
      stop();
    }
  }
}
