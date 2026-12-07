// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useMemo, useSyncExternalStore} from 'react';
import type {Context} from '@openrewind/core';
import {rewindSource, sourceIds} from '../shared/catalog-ui/services/sourceIds';
import locales from '../shared/rewind-ui/locales';
import type {LibraryEntry} from '../music-library';

const empty: readonly LibraryEntry[] = [];
const noSubscription = () => () => {};

export function downloadSourceName(id: string) {
  if (id === sourceIds.local) return rewindSource.name;
  if (id === sourceIds.netEase) return locales.NETEASE_MUSIC;
  if (id === sourceIds.qqMusic) return locales.QQ_MUSIC;
  return id;
}

export function useLibrarySources(ctx: Context, downloads: boolean) {
  const sources = useSyncExternalStore(
    (notify) => ctx.sources.subscribe(notify),
    () => ctx.sources.list(),
  );
  const entries = useSyncExternalStore(
    downloads ? ctx.musicLibrary.subscribe : noSubscription,
    () => (downloads ? ctx.musicLibrary.snapshot() : empty),
  );
  return useMemo(() => {
    const options = new Map<string, {id: string; name: string}>([[rewindSource.id, rewindSource]]);
    for (const source of sources) {
      if (
        source.id !== sourceIds.local &&
        (source.playlists ||
          source.favorites ||
          source.savedCollections ||
          source.trackActions?.includes('download'))
      ) {
        options.set(source.id, source);
      }
    }
    for (const {track, offlineFile} of entries) {
      const id = track.ref.sourceId;
      if (offlineFile && !options.has(id)) {
        options.set(id, {
          id,
          name: sources.find((source) => source.id === id)?.name ?? downloadSourceName(id),
        });
      }
    }
    return [...options.values()];
  }, [sources, entries]);
}
