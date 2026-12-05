// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {CatalogEntity, CatalogEntityKind, SourceEntities} from '@openrewind/music';
import type {SourceCatalog} from '@openrewind/music/catalog';
import {searchCatalogEntities, type SearchEntity} from './searchEntities';
import type {OnlineProvider} from './providers';
import {neteaseArtwork} from './netease/artwork';
import {albumRoute} from './albumRoute';

function describe(
  sourceId: string,
  api: OnlineProvider,
  kind: CatalogEntityKind,
  item: SearchEntity,
): CatalogEntity | undefined {
  const netease = api === 'netEase';
  if (kind === 'users') {
    if (netease && item.userId != null && item.nickname) {
      return {
        id: String(item.userId),
        title: item.nickname,
        artwork: item.avatarUrl,
        subtitle: item.signature,
        page: {
          id: 'UserPage',
          params: {
            sourceId,
            id: String(item.userId),
            title: item.nickname,
            artwork: item.avatarUrl,
            subtitle: item.signature,
          },
        },
      };
    }
    if (!netease && item.encrypt_uin && item.title) {
      return {
        id: item.encrypt_uin,
        title: item.title,
        artwork: item.pic?.replace(/^http:/, 'https:'),
        subtitle: item.fans_title,
        page: {
          id: 'UserPage',
          params: {
            sourceId,
            id: item.encrypt_uin,
            title: item.title,
            artwork: item.pic?.replace(/^http:/, 'https:'),
            subtitle: item.fans_title,
          },
        },
      };
    }
    return;
  }
  if (kind === 'playlists') {
    const id = item.id ?? item.dissid;
    const title = item.name || item.dissname;
    if (id == null || !title) return;
    const count = item.trackCount ?? item.song_count;
    return {
      id: String(id),
      title,
      artwork: item.coverImgUrl || item.imgurl?.replace(/^http:/, 'https:'),
      subtitle: [
        item.creator?.nickname || item.creator?.name,
        count == null ? undefined : count + ' 首',
      ]
        .filter(Boolean)
        .join(' · '),
      page: {id: sourceId + '.Playlist', params: {api, playlist: item}},
    };
  }
  const artist = kind === 'singers';
  const id = netease
    ? item.id
    : artist
      ? item.singerMID || item.mid
      : item.albumMID || item.mid || item.albummid;
  const name = netease ? item.name : artist ? item.singerName || item.name : item.albumName;
  const title = [name, netease && (item.alias?.[0] ?? item.transNames?.[0])]
    .filter(Boolean)
    .join(' · ');
  if (id == null || !title) return;
  const artwork = netease
    ? neteaseArtwork(artist ? item.img1v1Url : item.picUrl, 150)
    : (artist ? item.singerPic : item.albumPic)?.replace(/^http:/, 'https:');
  const albumCount = netease ? item.albumSize : item.albumNum;
  const subtitle = artist
    ? albumCount == null
      ? undefined
      : albumCount + ' 张专辑'
    : [netease ? item.artist?.name : item.singerName, item.publicTime].filter(Boolean).join(' · ');
  return {
    id: String(id),
    title,
    artwork,
    subtitle,
    page: artist
      ? {id: sourceId + '.ArtistPage', params: {api, item}}
      : {id: 'AlbumPage', params: {...albumRoute(api, item), sourceId, id: String(id)}},
  };
}

export function sourceEntities(sourceId: string, catalog: SourceCatalog): SourceEntities {
  const api = catalog.kind === 'netease' ? 'netEase' : 'qqMusic';
  return {
    kinds: ['singers', 'albums', 'playlists', 'users'],
    async search(kind, query, {offset, signal}) {
      if (!query.trim()) return {items: []};
      const page = await searchCatalogEntities(catalog, {query, kind, offset, signal});
      return {
        items: page.items.flatMap((item) => describe(sourceId, api, kind, item) ?? []),
        next: page.hasMore ? page.offset : undefined,
      };
    },
  };
}
