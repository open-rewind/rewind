// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {officialCatalog} from '../../../src/host/shared/catalog-ui/services/officialCatalog';
import type {CatalogHome} from '../../../src/host/shared/catalog-ui/accounts';
import {preservePlaylistOrder} from '../../../src/host/shared/catalog-ui/accounts';
import {playlistRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import locales from '../../../src/host/shared/rewind-ui/locales';
import timeFormatter from '../../../src/host/shared/rewind-ui/utils/timeFormatter';
import image from './netease.png';

function catalog(ctx: Context, signal: AbortSignal) {
  const api = officialCatalog(ctx.sources.get(ctx.pluginId));
  if (api?.kind !== 'netease') throw new Error('网易云音源未启用');
  return api.api.withSignal(signal);
}

export function neteaseHome(ctx: Context): CatalogHome {
  return {
    label: locales.NETEASE_MUSIC,
    image,
    emptyLabel: '无网易云歌单，点击获取',
    order: 10,
    openPlaylist: (playlist, index, profile) => {
      const route = playlistRoute({
        playlist,
        index,
        api: 'netEase',
        userId: profile?.userId,
        subscribed: true,
      });
      if (route) ctx.rewindUi.navigate('PlaylistPage', route);
    },
    displayPlaylist(item, owner) {
      const title = (item.name ?? '').replace(/\s最懂你.+首$/, '');
      return {
        title: title.includes('私人雷达') ? '[私人雷达]' : title,
        img: item.coverImgUrl ? item.coverImgUrl + '?param=200y200' : undefined,
        subtitle: item.trackCount == null ? undefined : `${item.trackCount} ${locales.SONG_COUNT}`,
        ownership:
          owner &&
          (String(item.creator?.userId ?? item.userId) === String(owner.userId)
            ? 'owned'
            : 'saved'),
      };
    },
    async refresh(state, sort, signal) {
      const id = state.loginProfile?.userId;
      if (!id) return;
      const api = catalog(ctx, signal);
      const response = await api.user_playlist(id);
      if (!Array.isArray(response?.playlist))
        throw new Error(response?.message || locales.PLAYLIST_FETCH_FAILED);
      const playlists = preservePlaylistOrder(
        state.playlists,
        response.playlist,
        sort,
        (item) => item.id,
      );
      return {playlists};
    },
    async onOpen(state, signal) {
      const api = catalog(ctx, signal);
      const id = state.loginProfile?.userId;
      const [refresh, birthday] = await Promise.allSettled([
        api.login_refresh(),
        id ? api.profile(id) : undefined,
      ]);
      if (birthday.status === 'fulfilled') {
        const response = birthday.value;
        const profile = response?.profile;
        if (
          !signal.aborted &&
          response?.code === 200 &&
          profile?.birthday != null &&
          timeFormatter.isToday(profile.birthday)
        )
          ctx.rewindUi.navigate('HappyBirthday', {
            profile: {...profile, birthday: profile.birthday},
          });
      }
      if (refresh.status === 'rejected') throw refresh.reason;
      if (birthday.status === 'rejected') throw birthday.reason;
    },
  };
}
