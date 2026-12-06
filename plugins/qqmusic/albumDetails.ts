// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {QQMusicCatalog, SourceAlbumDetails} from '@openrewind/music';
import {qqTrack} from './sourcePlaylists';
import {qqSavedCollections} from './savedCollections';

export function qqAlbumDetails(
  sourceId: string,
  catalog: QQMusicCatalog,
  sessionCatalog: (signal: AbortSignal) => QQMusicCatalog,
): SourceAlbumDetails {
  return {
    async read(id, signal) {
      const response = await catalog.withSignal(signal).album_song(id);
      if (!response?.list) throw new Error('QQ 音乐响应缺少专辑或曲目列表');
      return {
        tracks: response.list.map((item) => qqTrack(sourceId, item)),
        title: response.name,
        artist: response.singername,
        artistPage: response.singermid
          ? {
              sourceId,
              id: response.singermid,
              title: response.singername,
            }
          : undefined,
        artwork:
          'https://y.gtimg.cn/music/photo_new/T002R500x500M000' + encodeURIComponent(id) + '.jpg',
        published: response.aDate,
        company: response.company,
        description: response.desc,
        webUrl: 'https://y.qq.com/n/yqq/album/' + encodeURIComponent(id),
      };
    },
    favorite: {
      async has(id, signal) {
        const api = sessionCatalog(signal);
        const read = qqSavedCollections(() => api);
        let offset: number | undefined = 0;
        while (offset !== undefined) {
          const page = await read('album', {limit: 50, offset, signal});
          if (page.signedOut) return null;
          if (page.items.some((album) => album.id === id)) return true;
          offset = page.next;
        }
        return false;
      },
      set: (id, liked, signal) => sessionCatalog(signal).setAlbumFavorite(id, liked),
    },
  };
}
