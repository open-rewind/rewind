// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {trackKey} from '../music-library';

export const allFavoritesSourceId = 'rewind-favorites';

export async function readAllFavorites(ctx: Context, signal: AbortSignal) {
  const tracks = ctx.musicLibrary
    .snapshot()
    .filter(({liked}) => liked)
    .map(({track}) => track);
  const results = await Promise.allSettled(
    ctx.sources.list().flatMap((source) => {
      const accountId = ctx.catalogAccounts.get(source.id)?.snapshot().loginProfile?.userId;
      const favorites = source.favorites;
      if (accountId == null || !favorites) return [];
      return [
        (async function read() {
          const result: Track[] = [];
          let offset: number | undefined = 0;
          while (offset !== undefined) {
            const page = await favorites.list({accountId: String(accountId), signal, offset});
            signal.throwIfAborted();
            if (
              String(ctx.catalogAccounts.get(source.id)?.snapshot().loginProfile?.userId) !==
              String(accountId)
            )
              throw new Error(source.name + '账号已切换');
            result.push(...page.tracks.filter(({ref}) => ref.sourceId === source.id));
            if (page.next !== undefined && page.next <= offset)
              throw new Error(source.name + '喜爱列表游标无效');
            offset = page.next;
          }
          return result;
        })(),
      ];
    }),
  );
  signal.throwIfAborted();
  for (const result of results) {
    if (result.status === 'fulfilled') tracks.push(...result.value);
    else ctx.rewindUi.reportError(result.reason);
  }
  return [...new Map(tracks.map((track) => [trackKey(track.ref), track])).values()];
}
