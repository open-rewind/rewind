// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {SourceArtistDetails, NeteaseCatalog} from '@openrewind/music';
import {neteaseArtwork} from '../../src/host/shared/catalog-ui/services/netease/artwork';
import {neteaseTrack} from './sourcePlaylists';
import {neteaseSavedCollections} from './savedCollections';

export function neteaseArtistDetails(
  sourceId: string,
  catalog: NeteaseCatalog,
  sessionCatalog: (signal: AbortSignal) => NeteaseCatalog,
): SourceArtistDetails {
  const saved = neteaseSavedCollections(sessionCatalog);
  return {
    async read(id, signal) {
      const response = await catalog.withSignal(signal).artist(id);
      const artist = response?.artist;
      if (!artist) throw new Error(response?.message || '艺人资料读取失败');
      return {
        tracks: (response.hotSongs ?? []).map((item) => neteaseTrack(sourceId, item)),
        title: artist.name,
        artwork: neteaseArtwork(artist.img1v1Url, 500),
        subtitle: [
          ...new Set(
            [
              ...(Array.isArray(artist.transNames) ? artist.transNames : []),
              ...(artist.alias ?? []),
              artist.trans,
            ].filter((name): name is string => typeof name === 'string' && !!name),
          ),
        ].join(' / '),
        webUrl: 'https://music.163.com/m/artist?id=' + encodeURIComponent(id),
      };
    },
    async albums(id, signal) {
      const response = await catalog.withSignal(signal).artist_album(id);
      if (!response?.hotAlbums) throw new Error(response?.message || '艺人作品读取失败');
      return response.hotAlbums.flatMap((item) =>
        item.id == null || !item.name
          ? []
          : [
              {
                id: String(item.id),
                title: item.name,
                artwork: neteaseArtwork(item.picUrl, 240),
                subtitle: item.size == null ? undefined : item.size + ' 首',
                kind: item.type === '专辑' ? 'album' : 'single',
              },
            ],
      );
    },
    async videos(id, signal) {
      const response = await catalog.withSignal(signal).artist_mv(id);
      if (!response?.mvs) throw new Error(response?.message || '艺人音画读取失败');
      return response.mvs.flatMap((item) =>
        item.id == null || !item.name
          ? []
          : [
              {
                id: String(item.id),
                title: item.name,
                artwork: neteaseArtwork(item.imgurl, 300),
                subtitle: typeof item.publishTime === 'string' ? item.publishTime : undefined,
                page: {id: sourceId + '.Video', params: {api: 'netEase', mvid: item.id}},
              },
            ],
      );
    },
    favorite: {
      async has(id, signal) {
        let offset: number | undefined = 0;
        while (offset !== undefined) {
          const page = await saved('artist', {limit: 100, offset, signal});
          if (page.signedOut) return null;
          if (page.items.some((item) => item.id === id)) return true;
          offset = page.next != null && page.next > offset ? page.next : undefined;
        }
        return false;
      },
      async set(id, liked, signal) {
        const response = await sessionCatalog(signal).sublist_artist_add({
          id,
          op: liked ? 'sub' : 'unsub',
        });
        if (response?.code !== 200) throw new Error(response?.message || '艺人收藏更新失败');
      },
    },
  };
}
