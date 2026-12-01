// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getContext} from '../runtime';
import {fromTrack, toTrack} from '../../catalog-ui/services/cordisTracks';
import {getApi} from '../../catalog-ui/services/trackFields';
import type {PlaylistDocument} from './models';
import type {TrackFields} from '../../catalog-ui/services/track';
import {readSettings} from '../settings/preferences';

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
  async toPlaylist(data: PlaylistDocument, additions?: readonly TrackFields[]) {
    const alsoAdd = additions?.length && (await readSettings()).addPlaylistSongsToLibrary.on;
    await collection().replace(
      data.playlists.map((playlist) => ({
        id: playlist.id === undefined ? undefined : String(playlist.id),
        title: playlist.title,
        artwork: playlist.img,
        tracks: playlist.tracks.map((track) => toTrack(track, getApi(track))),
      })),
    );
    if (alsoAdd)
      await getContext().musicLibrary.setAdded(
        additions.map((track) => toTrack(track)),
        true,
      );
  },
};
