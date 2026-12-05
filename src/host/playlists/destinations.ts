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

export function collectDestinations(ctx: Context, sourceId?: string): PlaylistDestination[] {
  const device = devicePlaylistDestination(ctx);
  const source = sourceId && ctx.sources.get(sourceId);
  const remote = source ? sourcePlaylistDestination(source) : undefined;
  return [device, remote?.add ? remote : undefined].filter((item) => item !== undefined);
}

export function watchPlaylistOwner(ctx: Context, id: string, changed: () => void) {
  if (id === sourceIds.local)
    return ctx.on('internal/service', (name) => {
      if (name === 'playlists') changed();
    });
  const sources = ctx.sources;
  const source = sources.get(id);
  const accounts = ctx.get('catalogAccounts');
  const account = accounts?.get(id);
  const userId = account?.snapshot().loginProfile?.userId;
  const check = () => {
    if (
      sources.get(id) !== source ||
      accounts?.get(id) !== account ||
      account?.snapshot().loginProfile?.userId !== userId
    )
      changed();
  };
  const stops = [sources.subscribe(check), accounts?.subscribe(check), account?.subscribe(check)];
  return () => {
    for (const stop of stops) void stop?.();
  };
}

export function devicePlaylistDestination(ctx: Context): PlaylistDestination | undefined {
  const collection = ctx.get('playlists');
  if (!collection) return;
  return {
    id: sourceIds.local,
    name: '回听',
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

export function sourcePlaylistDestination(source: MusicSource): PlaylistDestination | undefined {
  const {id, name, playlists} = source;
  if (id === sourceIds.local || !playlists) return;
  return {
    id,
    name,
    list: (signal) => playlists.list({signal}),
    create: playlists.create && ((title, signal) => playlists.create!(title, {signal})),
    add:
      playlists.add &&
      (async (playlistId, tracks, signal) => {
        if (tracks.some(({ref}) => ref.sourceId !== id)) throw new Error('歌单只能加入同源歌曲');
        await playlists.add!(
          playlistId,
          tracks.map(({ref}) => ref),
          {signal},
        );
      }),
  };
}
