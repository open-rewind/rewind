// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {AlbumRoute, ArtistRoute, PlaylistRoute} from '@openrewind/music';
import type {PlaylistParams} from '../../rewind-ui/navigation/types';
import {isOnlineProvider, type Provider} from './providers';
import type {SearchEntity} from './searchEntities';
import {sourceIds} from './sourceIds';
import {neteaseArtwork} from './netease/artwork';

export function albumRoute(api: Provider, item: SearchEntity): AlbumRoute | undefined {
  if (!isOnlineProvider(api)) return;
  const id = api === 'netEase' ? item.id : item.albumMID || item.mid || item.albummid;
  if (id == null || id === '') return;
  return {
    sourceId: sourceIds[api],
    id: String(id),
    title: item.albumName || item.name || item.albumname,
    artwork: api === 'netEase' ? neteaseArtwork(item.picUrl, 500) : item.albumPic,
  };
}

export function artistRoute(api: Provider, item: SearchEntity): ArtistRoute | undefined {
  if (!isOnlineProvider(api)) return;
  const id = api === 'netEase' ? item.id : item.singerMID || item.mid;
  if (id == null || id === '') return;
  return {
    sourceId: sourceIds[api],
    id: String(id),
    title: item.singerName || item.name,
    artwork: api === 'netEase' ? neteaseArtwork(item.img1v1Url, 300) : item.singerPic,
  };
}

export function playlistRoute(params: PlaylistParams): PlaylistRoute | undefined {
  const {playlist, api} = params;
  if (!isOnlineProvider(api)) return;
  const id = playlist.id ?? playlist.dissid;
  const title = playlist.name || playlist.title || playlist.dissname;
  if (id == null || id === '' || !title) return;
  const sourceId = sourceIds[api];
  const {creator} = playlist;
  const owner = creator?.userId ?? playlist.userId;
  return {
    sourceId,
    id: String(id),
    title,
    artwork: (playlist.coverImgUrl || playlist.picurl || playlist.logo || playlist.imgurl)?.replace(
      /^http:/,
      'https:',
    ),
    creator:
      creator?.userId == null
        ? undefined
        : {
            sourceId,
            id: String(creator.userId),
            title: creator.nickname || creator.name,
            artwork: creator.avatarUrl,
          },
    writable:
      !params.isTopList &&
      (params.isCreatedByMe === true ||
        (params.userId != null && owner != null && String(params.userId) === String(owner))),
    webUrl:
      api === 'netEase'
        ? 'https://music.163.com/#/playlist?id=' + encodeURIComponent(String(id))
        : 'https://y.qq.com/n/ryqq/playlist/' + encodeURIComponent(String(id)),
  };
}
