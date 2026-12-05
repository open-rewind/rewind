// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {NeteaseCatalog, SavedCollections} from '@openrewind/music';
import {neteaseArtwork} from '../../src/host/shared/catalog-ui/services/netease/artwork';

export function neteaseSavedCollections(
  catalog: (signal: AbortSignal) => NeteaseCatalog,
): SavedCollections {
  return async (kind, {offset, limit, signal}) => {
    const api = catalog(signal);
    const result = await (kind === 'artist'
      ? api.sublist_artist({offset, limit})
      : api.sublist_album({offset, limit}));
    if (result.code === 301) return {signedOut: true};
    if (result.code !== 200 || !result.data)
      throw new Error(result.message || '网易云收藏读取失败（' + result.code + '）');
    const items = result.data.map((item) => {
      if (item.id == null || !item.name) throw new Error('网易云音乐收藏缺少名称或标识');
      const artist = kind === 'artist';
      const artwork = artist ? item.img1v1Url : item.picUrl;
      return {
        id: String(item.id),
        title: item.name,
        artwork: typeof artwork === 'string' ? neteaseArtwork(artwork, 200) : undefined,
        byline: !artist && Array.isArray(item.artists) ? item.artists[0]?.name : undefined,
        count:
          artist && typeof item.albumSize === 'number'
            ? item.albumSize
            : typeof item.size === 'number'
              ? item.size
              : undefined,
        page: {
          id: artist ? 'org.openrewind.netease.ArtistPage' : 'AlbumPage',
          params: artist
            ? {api: 'netEase', item}
            : {sourceId: 'org.openrewind.netease', id: String(item.id), title: item.name},
        },
      };
    });
    return {
      items,
      next:
        items.length && (result.hasMore ?? items.length === limit)
          ? offset + items.length
          : undefined,
    };
  };
}
