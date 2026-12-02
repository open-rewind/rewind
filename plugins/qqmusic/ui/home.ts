// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {officialCatalog} from '../../../src/host/shared/catalog-ui/services/officialCatalog';
import type {QQMusicCatalog} from '@openrewind/music';
import type {CatalogHome} from '../../../src/host/shared/catalog-ui/accounts';
import {preservePlaylistOrder} from '../../../src/host/shared/catalog-ui/accounts';
import type {TrackId} from '../../../src/host/shared/catalog-ui/services/track';
import type {Playlist} from '../../../src/host/shared/rewind-ui/storage/models';
import locales from '../../../src/host/shared/rewind-ui/locales';
import image from './qqmusic.png';

export async function readQQPlaylists(api: QQMusicCatalog, id: TrackId) {
  const [data, saved, session, owned] = await Promise.all([
    api.profile(id),
    api.user_created_list(id),
    api.getSession(),
    api.ownedPlaylists(),
  ]);
  if (!data?.mymusic || !data.mydiss?.list || !saved)
    throw new Error(locales.PLAYLIST_FETCH_FAILED);
  const own = Boolean(session.musicKey) && String(id) === session.musicId;
  const liked = data.mymusic.find(
    (item) => (item.title === '喜欢' || item.title === '我喜欢') && (own || item.type !== 0),
  );
  const playlists = new Map<string, Playlist>();
  const created = owned.map((item) => ({
    id: item.id,
    title: item.title,
    dirid: item.dirId,
    picurl: item.artwork,
    subtitle: item.trackCount == null ? undefined : String(item.trackCount),
  }));
  for (const item of [
    ...(liked ? [liked] : []),
    ...created,
    ...data.mydiss.list,
    ...saved,
  ] as Playlist[]) {
    const key = item.id ?? item.dissid;
    if (key != null && !playlists.has(String(key))) playlists.set(String(key), item);
  }
  return {
    profile: {userId: id, avatarUrl: data.creator.headpic, nickname: data.creator.nick},
    playlists: [...playlists.values()],
    own,
    liked,
  };
}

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
      const id = state.loginProfile?.userId;
      if (!id) return;
      const source = officialCatalog(ctx.sources.get(ctx.pluginId));
      if (source?.kind !== 'qqmusic') throw new Error('QQ 音乐音源未启用');
      const api = source.api.withSignal(signal);
      const {playlists: items, own, liked} = await readQQPlaylists(api, id);
      const playlists = preservePlaylistOrder(
        state.playlists,
        items,
        sort,
        (item) => item.id || item.dissid,
      );
      const list = own ? liked?.id || liked?.dissid : undefined;
      const tracks = list ? (await api.disslist({id: list, qq: id}))?.[0]?.songlist : undefined;
      const likes = tracks?.map((song) => {
        const mid = song.songmid || song.mid;
        if (!mid) throw new Error('QQ 喜欢列表缺少歌曲标识');
        return mid;
      });
      return likes ? {playlists, likes} : {playlists};
    },
  };
}
