// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getContext} from '../runtime';
import {fromTrack, toTrack} from '../../catalog-ui/services/cordisTracks';
import type {PlaylistDocument} from './models';
import type {TrackFields} from '../../catalog-ui/services/track';
import type {Provider} from '../../catalog-ui/services/providers';

function collection() {
  const service = getContext().get('playlists');
  if (!service) throw new Error('本地歌单插件未启用');
  return service;
}

export default {
  async getPlaylist(): Promise<PlaylistDocument> {
    return {
      playlists: collection()
        .snapshot()
        .map((playlist) => ({
          id: playlist.id,
          title: playlist.title,
          img: playlist.artwork,
          tracks: playlist.tracks.map(fromTrack),
        })),
    };
  },
  create(title: string, artwork?: string) {
    return collection().create(title, artwork);
  },
  remove(id: string) {
    return collection().remove(id);
  },
  prepend(id: string, tracks: readonly TrackFields[], fallback: Provider) {
    return collection().add(
      id,
      tracks.map((track) => toTrack(track, fallback)),
      'start',
    );
  },
  async removeTracks(id: string, tracks: readonly TrackFields[]) {
    const playlists = collection();
    await playlists.removeTrack(
      id,
      tracks.map((track) => toTrack(track)),
    );
    return (
      playlists
        .snapshot()
        .find((playlist) => playlist.id === id)
        ?.tracks.map(fromTrack) ?? []
    );
  },
};
