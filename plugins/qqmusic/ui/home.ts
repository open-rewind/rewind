// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {CatalogHome} from '../../shared/catalog-ui/accounts';
import {preservePlaylistOrder} from '../../shared/catalog-ui/accounts';
import type {Playlist} from '../../shared/rewind-ui/storage/models';
import locales from '../../shared/rewind-ui/locales';
import image from './qqmusic.png';

function describe(item: Playlist) {
  return item.title
    ? {
        title: item.title,
        picurl: item.picurl || undefined,
        num: item.subtitle?.replace(/首.+/, ''),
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
    openHeader: () => ctx.rewindUi.navigate('WebViewPage', {url: 'https://y.qq.com/'}),
    openPlaylist: (item, index) =>
      ctx.rewindUi.navigate('Playlist', {
        playlist: describe(item),
        index,
        api: 'qqMusic',
        subscribed: true,
      }),
    displayPlaylist(item) {
      const {title, picurl, num} = describe(item);
      return {
        title,
        img: picurl,
        subtitle: num == null ? undefined : `${num} ${locales.SONG_COUNT}`,
      };
    },
    async refresh(state, sort, signal) {
      const id = state.profile?.userId;
      if (!id) return;
      const source = ctx.sources.get(ctx.pluginId)?.catalog;
      if (source?.kind !== 'qqmusic') throw new Error('QQ 音乐音源未启用');
      const api = source.api.withSignal(signal);
      const profile = await api.profile(id);
      if (!profile?.mymusic || !profile.mydiss?.list)
        throw new Error(locales.PLAYLIST_FETCH_FAILED);
      const created = await api.user_created_list(id);
      if (!created) throw new Error(locales.PLAYLIST_FETCH_FAILED);
      const liked = profile.mymusic.find(
        (item) => item.title === '喜欢' || item.title === '我喜欢',
      );
      const items = [...(liked ? [liked] : []), ...profile.mydiss.list, ...created];
      const playlists = preservePlaylistOrder(
        state.playlists,
        items,
        sort,
        (item) => item.id || item.dissid,
      );
      const list = playlists[0]?.id;
      const tracks = list ? (await api.disslist({id: list}))?.[0]?.songlist : undefined;
      const likes = tracks?.map((song) => {
        const mid = song.songmid || song.mid;
        if (!mid) throw new Error('QQ 喜欢列表缺少歌曲标识');
        return mid;
      });
      return {playlists, likes: likes ?? state.likes};
    },
  };
}
