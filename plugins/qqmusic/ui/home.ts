// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {CatalogHome} from '../../../src/host/shared/catalog-ui/accounts';
import {preservePlaylistOrder} from '../../../src/host/shared/catalog-ui/accounts';
import {playlistRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import type {Playlist} from '../../../src/host/shared/rewind-ui/storage/models';
import locales from '../../../src/host/shared/rewind-ui/locales';
import image from './qqmusic.png';

function describe(item: Playlist) {
  return item.title
    ? {
        title: item.title,
        picurl: item.picurl || undefined,
        num: item.trackCount ?? item.subtitle?.replace(/首.+/, ''),
        trackCount: item.trackCount,
        id: item.id || item.dissid,
        dirid: item.dirid,
      }
    : {
        title: item.dissname,
        picurl: item.logo,
        num: item.songnum,
        id: item.dissid,
        dirid: item.dirid,
      };
}

export function qqHome(ctx: Context): CatalogHome {
  return {
    label: locales.QQ_MUSIC,
    image,
    emptyLabel: '无QQ音乐歌单，点击获取',
    order: 20,
    openPlaylist: (item, index, profile) => {
      const route = playlistRoute({
        playlist: describe(item),
        index,
        api: 'qqMusic',
        subscribed: true,
        isCreatedByMe: !!profile && item.dirid != null,
      });
      if (route) ctx.rewindUi.navigate('PlaylistPage', route);
    },
    displayPlaylist(item, owner) {
      const {title, picurl, num} = describe(item);
      return {
        title,
        img: picurl,
        subtitle: num == null ? undefined : `${num} ${locales.SONG_COUNT}`,
        ownership: owner && (item.dirid != null ? 'owned' : 'saved'),
      };
    },
    async refresh(state, sort, signal) {
      const id = state.loginProfile?.userId;
      if (!id) return;
      const source = ctx.sources.get(ctx.pluginId);
      if (!source?.playlists) throw new Error('QQ 音乐歌单未启用');
      const items: Playlist[] = (await source.playlists.list({signal})).map((item) => ({
        id: item.id,
        title: item.title,
        picurl: item.artwork,
        trackCount: item.trackCount,
        dirid: 'dirId' in item && typeof item.dirId === 'number' ? item.dirId : undefined,
      }));
      const playlists = preservePlaylistOrder(
        state.playlists,
        items,
        sort,
        (item) => item.id || item.dissid,
      );
      return {playlists};
    },
  };
}
