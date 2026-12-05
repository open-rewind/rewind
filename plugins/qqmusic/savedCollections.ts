// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {QQMusicCatalog, SavedCollections} from '@openrewind/music';

type CollectionCatalog = Pick<
  QQMusicCatalog,
  'getSession' | 'user_subed_artist' | 'user_subed_album'
>;

export function qqSavedCollections(
  catalog: (signal: AbortSignal) => CollectionCatalog,
): SavedCollections {
  return async (kind, {offset, limit, signal}) => {
    const api = catalog(signal);
    const session = await api.getSession();
    if (!session.musicKey || !session.musicId) return {signedOut: true};
    if (kind === 'artist') {
      const {items, hasMore} = await api.user_subed_artist({offset, limit});
      return {
        items: items.map((item) => ({
          id: item.mid,
          title: item.name,
          artwork:
            item.pic || 'https://y.gtimg.cn/music/photo_new/T001R150x150M000' + item.mid + '.jpg',
          page: {
            id: 'ArtistPage',
            params: {sourceId: 'org.openrewind.qqmusic', id: item.mid, title: item.name},
          },
        })),
        next: items.length && hasMore ? offset + items.length : undefined,
      };
    }
    const albums = await api.user_subed_album({
      offset,
      limit,
      cookies: session.cookies,
      userId: session.musicId,
    });
    if (!albums) throw new Error('QQ 音乐响应缺少收藏专辑列表');
    const items = albums.map((item) => {
      const mid = item.albumMID || item.albummid || item.mid;
      const name = item.albumName || item.albumname || item.name;
      if (typeof mid !== 'string' || typeof name !== 'string' || !mid || !name)
        throw new Error('QQ 音乐收藏专辑缺少名称或标识');
      return {
        id: mid,
        title: name,
        byline: typeof item.singername === 'string' ? item.singername : undefined,
        count:
          typeof item.size === 'number'
            ? item.size
            : typeof item.songnum === 'number'
              ? item.songnum
              : undefined,
        artwork:
          item.albumPic ||
          (typeof item.pic === 'string' && item.pic) ||
          'https://y.gtimg.cn/music/photo_new/T002R150x150M000' + mid + '.jpg',
        page: {
          id: 'AlbumPage',
          params: {sourceId: 'org.openrewind.qqmusic', id: mid, title: name},
        },
      };
    });
    return {items, next: items.length === limit ? offset + items.length : undefined};
  };
}
