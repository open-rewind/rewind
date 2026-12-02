// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {CatalogTrackFields, NeteaseCatalog, SourcePlaylists, Track} from '@openrewind/music';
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
    async create(title, {signal}) {
      const api = catalog(signal);
      if ((await currentUser(api)) == null) throw new Error('请先登录网易云音乐');
      const result = await api.playlist_create(title);
      accepted(result);
      if (!result.playlist?.id || !result.playlist.name)
        throw new Error('网易云创建响应缺少歌单标识或名称，请刷新歌单');
      return {id: String(result.playlist.id), title: result.playlist.name, writable: true};
    },
    async add(id, tracks, {signal}) {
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
      accepted(await api.playlist_tracks({pid: id, tracks: tracks.map(({trackId}) => trackId)}));
    },
  };
}
