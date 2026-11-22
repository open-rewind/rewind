// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {NeteaseCatalog} from '@openrewind/music';
import type {RequestScope} from '../../shared/requests';
import {createNeteaseHttp} from './http';
import {createAccount} from './account';
import {createCatalog} from './catalog';
import {createTracks} from './tracks';
import {createPlaylists} from './playlists';
import {createDiscovery} from './discovery';
import {createComments} from './comments';
import {playlist_category_names} from './playlistCategories';

export function createNeteaseCatalog(scope: RequestScope, signal?: AbortSignal): NeteaseCatalog {
  const http = createNeteaseHttp(scope, signal);
  const account = createAccount(http);
  const tracks = createTracks(http);
  const guarded = scope.guard({
    ...account,
    ...createCatalog(http),
    ...tracks,
    ...createPlaylists(http, tracks.song_detail),
    ...createDiscovery(http),
    ...createComments(http),
    playlist_category_names,
  });
  return {
    ...guarded,
    async acceptWebSession() {
      const result = await account.login_status();
      if (result.code !== 200 || !result.profile || !result.account)
        throw new Error('网易云尚未建立音乐授权会话');
      scope.cancel();
      return result;
    },
    async login_out() {
      scope.cancel();
      const result = await account.login_out();
      await http.clearSession();
      return result;
    },
  };
}
