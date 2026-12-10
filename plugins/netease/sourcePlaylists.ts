// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {
  CatalogTrackFields,
  FavoriteRequest,
  NeteaseCatalog,
  SourceFavorites,
  SourcePlaylists,
  Track,
  TrackRef,
} from '@openrewind/music';
import {neteaseArtwork} from '../../src/host/shared/catalog-ui/services/netease/artwork';

export function neteaseTrack(sourceId: string, item: CatalogTrackFields): Track {
  if (item.id == null || !item.name) throw new Error('网易云曲目缺少标识或标题');
  const album = Array.isArray(item.al) ? undefined : item.al;
  const legacy = typeof item.album === 'object' ? item.album : undefined;
  return {
    ref: {sourceId, trackId: String(item.mainTrackId ?? item.id)},
    title: item.name,
    artists: (item.artists ?? item.ar ?? []).flatMap(({name}) => (name ? [name] : [])),
    album: album?.name ?? legacy?.name ?? undefined,
    durationMs: item.duration ?? item.dt,
    artwork: neteaseArtwork(album?.picUrl || legacy?.picUrl),
    catalogTrack: {...item, api: 'netEase'},
  };
}

function accepted(result: {code: number; message?: string | null; msg?: string | null}) {
  if (result.code !== 200)
    throw new Error(result.message || result.msg || '网易云歌单业务码 ' + result.code);
}

async function currentUser(api: NeteaseCatalog) {
  const result = await api.login_status();
  if (result.code === 301) return undefined;
  accepted(result);
  return result.profile?.userId;
}

export function neteasePlaylists(
  sourceId: string,
  catalog: (signal: AbortSignal) => NeteaseCatalog,
): SourcePlaylists {
  async function subscription(api: NeteaseCatalog, user: number | string, id: string) {
    const response = await api.user_playlist(user);
    accepted(response);
    if (!response.playlist) throw new Error('网易云响应缺少歌单列表');
    const entry = response.playlist.find((playlist) => String(playlist.id) === id);
    if (entry && String(entry.userId ?? entry.creator?.userId) === String(user)) return null;
    return !!entry;
  }

  async function edit(
    op: 'add' | 'del',
    id: string,
    tracks: readonly TrackRef[],
    signal: AbortSignal,
  ) {
    if (!/^\d+$/.test(id) || tracks.some(({trackId}) => !/^\d+$/.test(trackId)))
      throw new Error('网易云歌单或曲目标识无效');
    const api = catalog(signal);
    const user = await currentUser(api);
    if (user == null) throw new Error('请先登录网易云音乐');
    const result = await api.user_playlist(user);
    accepted(result);
    const item = result.playlist?.find((playlist) => String(playlist.id) === id);
    if (!item || String(item.userId ?? item.creator?.userId) !== String(user))
      throw new Error('当前账号无权编辑此歌单');
    accepted(await api.playlist_tracks({op, pid: id, tracks: tracks.map(({trackId}) => trackId)}));
  }
  return {
    async list({signal}) {
      const api = catalog(signal);
      const user = await currentUser(api);
      if (user == null) return [];
      const result = await api.user_playlist(user);
      accepted(result);
      if (!result.playlist) throw new Error('网易云响应缺少歌单列表');
      return result.playlist.map((item) => {
        if (item.id == null || !item.name) throw new Error('网易云歌单缺少标识或名称');
        return {
          id: String(item.id),
          title: item.name,
          artwork: neteaseArtwork(item.coverImgUrl),
          trackCount: item.trackCount,
          writable: String(item.userId ?? item.creator?.userId) === String(user),
        };
      });
    },
    async tracks(id, {signal}) {
      const result = await catalog(signal).playlist_detail(id, true);
      accepted(result);
      if (!result.playlist?.tracks) throw new Error('网易云歌单缺少歌曲列表');
      return result.playlist.tracks.map((item) => neteaseTrack(sourceId, item));
    },
    favorite: {
      async has(id, signal) {
        const api = catalog(signal);
        const user = await currentUser(api);
        return user == null ? null : subscription(api, user, id);
      },
      async set(id, liked, signal) {
        if (!/^\d+$/.test(id)) throw new Error('网易云歌单标识无效');
        const api = catalog(signal);
        const user = await currentUser(api);
        if (user == null) throw new Error('请先登录网易云音乐');
        const current = await subscription(api, user, id);
        if (current == null) throw new Error('自己的歌单已在资料库');
        if (current === liked) return;
        accepted(await api.subscribe_playlist({id, op: liked ? 'subscribe' : 'unsubscribe'}));
        if ((await currentUser(api)) !== user || (await subscription(api, user, id)) !== liked)
          throw new Error('网易云音乐尚未确认收藏变更');
      },
    },
    async create(title, {signal}) {
      const api = catalog(signal);
      if ((await currentUser(api)) == null) throw new Error('请先登录网易云音乐');
      const result = await api.playlist_create(title);
      accepted(result);
      if (!result.playlist?.id || !result.playlist.name)
        throw new Error('网易云创建响应缺少歌单标识或名称，请刷新歌单');
      return {id: String(result.playlist.id), title: result.playlist.name, writable: true};
    },
    add: (id, tracks, {signal}) => edit('add', id, tracks, signal),
    remove: (id, tracks, {signal}) => edit('del', id, tracks, signal),
  };
}

export function neteaseFavorites(
  sourceId: string,
  catalog: (signal: AbortSignal) => NeteaseCatalog,
): SourceFavorites {
  async function account(options: FavoriteRequest) {
    const api = catalog(options.signal);
    const userId = await currentUser(api);
    if (userId == null || String(userId) !== options.accountId)
      throw new Error('请重新登录网易云音乐');
    return api;
  }
  async function likedIds(api: NeteaseCatalog, accountId: string) {
    const result = await api.likelist(accountId);
    accepted(result);
    if (!result.ids) throw new Error('网易云响应缺少喜欢列表');
    return result.ids;
  }
  return {
    async has(track, options) {
      const ids = await likedIds(await account(options), options.accountId);
      return ids.some((id) => String(id) === track.ref.trackId);
    },
    async list(options) {
      const api = await account(options);
      const ids = await likedIds(api, options.accountId);
      const page = ids.slice(options.offset, options.offset + 50);
      if (!page.length) return {tracks: []};
      const result = await api.song_detail(page.map((id) => ({id})));
      if (!result) throw new Error('网易云响应缺少喜欢歌曲详情');
      const end = options.offset + page.length;
      return {
        tracks: result.songs.map((item) => neteaseTrack(sourceId, item)),
        next: end < ids.length ? end : undefined,
      };
    },
    async set(track, liked, options) {
      const api = await account(options);
      if (!/^\d+$/.test(track.ref.trackId)) throw new Error('网易云歌曲标识无效');
      accepted(await api.like({id: track.ref.trackId, isLike: liked}));
      const ids = await likedIds(api, options.accountId);
      if (ids.some((id) => String(id) === track.ref.trackId) !== liked)
        throw new Error('网易云音乐尚未确认喜爱变更');
    },
  };
}
