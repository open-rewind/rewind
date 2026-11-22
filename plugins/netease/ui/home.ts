// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {CatalogHome} from '../../shared/catalog-ui/accounts';
import {preservePlaylistOrder} from '../../shared/catalog-ui/accounts';
import locales from '../../shared/rewind-ui/locales';
import timeFormatter from '../../shared/rewind-ui/utils/timeFormatter';
import image from './netease.png';

function catalog(ctx: Context, signal: AbortSignal) {
  const api = ctx.sources.get(ctx.pluginId)?.catalog;
  if (api?.kind !== 'netease') throw new Error('网易云音源未启用');
  return api.api.withSignal(signal);
}

export function neteaseHome(ctx: Context): CatalogHome {
  return {
    label: locales.NETEASE_MUSIC,
    image,
    emptyLabel: '无网易云歌单，点击获取',
    order: 10,
    openHeader: () => ctx.rewindUi.navigate('UserManager'),
    openPlaylist: (playlist, index, profile) =>
      ctx.rewindUi.navigate('Playlist', {
        playlist,
        index,
        api: 'netEase',
        userId: profile?.userId,
        subscribed: true,
      }),
    displayPlaylist(item) {
      const title = (item.name ?? '').replace(/\s最懂你.+首$/, '');
      return {
        title: title.includes('私人雷达') ? '[私人雷达]' : title,
        img: item.coverImgUrl ? item.coverImgUrl + '?param=200y200' : undefined,
        subtitle: `${item.trackCount} ${locales.SONG_COUNT}`,
      };
    },
    async refresh(state, sort, signal) {
      const id = state.profile?.userId;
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
      const likes = await api.likelist(id);
      return {playlists, likes: likes?.code === 200 ? (likes.ids ?? state.likes) : state.likes};
    },
    async onOpen(state, signal) {
      const api = catalog(ctx, signal);
      const id = state.profile?.userId;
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
