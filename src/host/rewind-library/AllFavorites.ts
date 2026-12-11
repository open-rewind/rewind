// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {trackKey} from '../music-library';
import {errorMessage} from '../shared/rewind-ui/utils/types';

export const allFavoritesSourceId = 'rewind-favorites';

export interface FavoritesSourceCursor {
  readonly sourceId: string;
  readonly accountId: string;
  readonly offset: number;
}

export interface FavoritesCursor {
  readonly sources: readonly FavoritesSourceCursor[];
  readonly seen: ReadonlySet<string>;
}

export interface FavoritesSourceError {
  readonly sourceId: string;
  readonly name: string;
  readonly message: string;
  readonly retry: FavoritesSourceCursor;
}

export interface FavoritesPage {
  readonly tracks: readonly Track[];
  readonly errors: readonly FavoritesSourceError[];
  readonly next?: FavoritesCursor;
}

export function createFavoritesCursor(ctx: Context): {
  initial: readonly Track[];
  cursor?: FavoritesCursor;
} {
  const seen = new Set<string>();
  const initial: Track[] = [];
  for (const entry of ctx.musicLibrary.snapshot()) {
    if (!entry.liked) continue;
    const key = trackKey(entry.track.ref);
    if (seen.has(key)) continue;
    seen.add(key);
    initial.push(entry.track);
  }
  const sources = ctx.sources.list().flatMap((source) => {
    const accountId = ctx.catalogAccounts.get(source.id)?.snapshot().loginProfile?.userId;
    if (accountId == null || !source.favorites) return [];
    return [{sourceId: source.id, accountId: String(accountId), offset: 0}];
  });
  return {initial, cursor: sources.length ? {sources, seen} : undefined};
}

function interleave(batches: readonly (readonly Track[])[]) {
  const merged: Track[] = [];
  const limit = batches.reduce((max, items) => Math.max(max, items.length), 0);
  for (let index = 0; index < limit; index++) {
    for (const items of batches) {
      if (index < items.length) merged.push(items[index]);
    }
  }
  return merged;
}

export async function readAllFavoritesPage(
  ctx: Context,
  cursor: FavoritesCursor,
  signal: AbortSignal,
): Promise<FavoritesPage> {
  const entries = cursor.sources;
  const results = await Promise.allSettled(
    entries.map(async (entry) => {
      const source = ctx.sources.get(entry.sourceId);
      if (!source?.favorites) return {tracks: [] as Track[]};
      const page = await source.favorites.list({
        accountId: entry.accountId,
        signal,
        offset: entry.offset,
      });
      signal.throwIfAborted();
      const current = ctx.catalogAccounts.get(source.id)?.snapshot().loginProfile?.userId;
      if (current == null || String(current) !== entry.accountId)
        throw new Error(source.name + '账号已切换');
      if (page.next !== undefined && page.next <= entry.offset)
        throw new Error(source.name + '喜爱列表游标无效');
      return {
        tracks: page.tracks.filter(({ref}) => ref.sourceId === source.id),
        next: page.next === undefined ? undefined : {...entry, offset: page.next},
      };
    }),
  );
  signal.throwIfAborted();
  const batches: Track[][] = [];
  const errors: FavoritesSourceError[] = [];
  const remaining: FavoritesSourceCursor[] = [];
  results.forEach((result, index) => {
    const entry = entries[index];
    if (result.status === 'fulfilled') {
      batches.push(result.value.tracks);
      if (result.value.next) remaining.push(result.value.next);
    } else {
      errors.push({
        sourceId: entry.sourceId,
        name: ctx.sources.get(entry.sourceId)?.name ?? entry.sourceId,
        message: errorMessage(result.reason),
        retry: entry,
      });
    }
  });
  const seen = new Set(cursor.seen);
  const tracks: Track[] = [];
  for (const track of interleave(batches)) {
    const key = trackKey(track.ref);
    if (seen.has(key)) continue;
    seen.add(key);
    tracks.push(track);
  }
  return {
    tracks,
    errors,
    next: remaining.length ? {sources: remaining, seen} : undefined,
  };
}
