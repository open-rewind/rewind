// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {NeteaseCatalog, SourceAlbumDetails} from '@openrewind/music';
import {neteaseArtwork} from '../../src/host/shared/catalog-ui/services/netease/artwork';
import {neteaseTrack} from './sourcePlaylists';
import {neteaseSavedCollections} from './savedCollections';

export function neteaseAlbumDetails(
  sourceId: string,
  catalog: NeteaseCatalog,
  sessionCatalog: (signal: AbortSignal) => NeteaseCatalog,
): SourceAlbumDetails {
  return {
    async read(id, signal) {
      const response = await catalog.withSignal(signal).album(id);
      if (response?.code !== 200) throw new Error(response?.message || '网易云专辑读取失败');
      const album = response.album;
      const tracks = response.songs ?? album?.songs;
      if (!album || !tracks) throw new Error('网易云响应缺少专辑或曲目列表');
      return {
        tracks: tracks.map((item) => neteaseTrack(sourceId, item)),
        title: album.name,
        artist:
          album.artists
            ?.map(({name}) => name)
            .filter(Boolean)
            .join(' / ') || album.artist?.name,
        artistPage:
          album.artist?.id == null
            ? undefined
            : {
                sourceId,
                id: String(album.artist.id),
                title: album.artist.name,
              },
        artwork: neteaseArtwork(album.picUrl, 500),
        published: album.publishTime || null,
        company: album.company,
        description: album.description,
        webUrl: 'https://music.163.com/m/album?id=' + encodeURIComponent(id),
      };
    },
    favorite: {
      async has(id, signal) {
        const api = sessionCatalog(signal);
        const read = neteaseSavedCollections(() => api);
        const limit = 50;
        let offset: number | undefined = 0;
        while (offset !== undefined) {
          const page = await read('album', {limit, offset, signal});
          if (page.signedOut) return null;
          if (page.items.some((album) => album.id === id)) return true;
          offset = page.next;
        }
        return false;
      },
      async set(id, liked, signal) {
        const response = await sessionCatalog(signal).sublist_album_add({
          id,
          op: liked ? 'sub' : 'unsub',
        });
        if (response?.code !== 200) throw new Error(response?.message || '网易云收藏专辑更新失败');
      },
    },
  };
}
