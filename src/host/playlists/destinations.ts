// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {MusicSource, SourcePlaylist, Track} from '@openrewind/music';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';

export interface PlaylistDestination {
  id: string;
  name: string;
  list(signal: AbortSignal): Promise<readonly SourcePlaylist[]>;
  create?(title: string, signal: AbortSignal, artwork?: string): Promise<SourcePlaylist>;
  add?(playlistId: string, tracks: readonly Track[], signal: AbortSignal): Promise<void>;
}

export function playlistDestination(
  ctx: Context,
  source: MusicSource,
): PlaylistDestination | undefined {
  const {id, name, playlists} = source;
  if (id === sourceIds.local) {
    const collection = ctx.get('playlists');
    if (!collection) return;
    return {
      id,
      name,
      async list() {
        return collection
          .snapshot()
          .map((item) => ({...item, trackCount: item.tracks.length, writable: true}));
      },
      async create(title, signal, artwork) {
        signal.throwIfAborted();
        const playlist = await collection.create(title, artwork);
        return {...playlist, writable: true};
      },
      async add(playlistId, tracks, signal) {
        signal.throwIfAborted();
        await collection.add(playlistId, tracks, 'start');
      },
    };
  }
  if (!playlists) return;
  return {
    id,
    name,
    list: (signal) => playlists.list({signal}),
    create: playlists.create && ((title, signal) => playlists.create!(title, {signal})),
    add:
      playlists.add &&
      ((playlistId, tracks, signal) =>
        playlists.add!(
          playlistId,
          tracks.map(({ref}) => ref),
          {signal},
        )),
  };
}
