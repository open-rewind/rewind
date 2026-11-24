// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getApi, getTrackKey} from '../../shared/catalog-ui/services/trackFields';
import type {Provider, OnlineProvider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {PlaylistDocument} from '../../shared/rewind-ui/storage/models';
import {onlineProvider} from './trackCapabilities';

export function onlineCollection(
  tracks: readonly TrackFields[],
  fallback: Provider,
): OnlineProvider | undefined {
  if (!tracks.length) return undefined;
  const api = onlineProvider(tracks[0], fallback);
  return api && tracks.every((track) => onlineProvider(track, fallback) === api) ? api : undefined;
}
export function addToLocalPlaylist(
  current: PlaylistDocument,
  index: number,
  tracks: readonly TrackFields[],
  fallback: Provider,
): PlaylistDocument {
  if (!current.playlists[index]) throw new Error('本地歌单已不存在');
  const additions = tracks.map((track) => ({...track, api: getApi(track, fallback)}));
  const keys = new Set(additions.map((track) => getTrackKey(track)));
  return {
    ...current,
    playlists: current.playlists.map((playlist, itemIndex) =>
      itemIndex === index
        ? {
            ...playlist,
            tracks: [
              ...additions,
              ...playlist.tracks.filter((track) => !keys.has(getTrackKey(track))),
            ],
          }
        : playlist,
    ),
  };
}
