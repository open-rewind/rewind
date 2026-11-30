// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource} from '@openrewind/music';
import {officialCatalog} from '../../shared/catalog-ui/services/officialCatalog';
import {neteaseArtwork} from '../../shared/catalog-ui/services/netease/artwork';
import type {SuggestionSource} from './SearchSuggestions';

export function catalogSuggestions(source: MusicSource): SuggestionSource | undefined {
  const catalog = officialCatalog(source);
  if (!catalog) return undefined;
  return {
    details: true,
    async load(query, signal) {
      if (catalog.kind === 'netease') {
        const response = await catalog.api.withSignal(signal).search_suggest(query);
        if (response.code !== 200)
          throw new Error(`${source.name} · ${response.message || response.code}`);
        if (!response.result) throw new Error(`${source.name}搜索建议缺少结果`);
        const {songs = [], artists = [], albums = []} = response.result;
        return {
          songs: songs.map((song) => {
            const album = typeof song.album === 'object' ? song.album : undefined;
            return {
              ...song,
              api: 'netEase' as const,
              sourceName: source.name,
              artwork: neteaseArtwork(album?.picUrl, 150),
            };
          }),
          artists: artists.map((artist) => ({
            ...artist,
            api: 'netEase' as const,
            sourceName: source.name,
            artwork: neteaseArtwork(artist.img1v1Url || artist.picUrl, 150),
          })),
          albums: albums.map((album) => ({
            ...album,
            api: 'netEase' as const,
            sourceName: source.name,
            artwork: neteaseArtwork(album.picUrl, 150),
          })),
        };
      }
      const response = await catalog.api.withSignal(signal).search_suggest(query);
      if (response?.code !== 0)
        throw new Error(`${source.name} · ${response?.message || response?.code}`);
      if (!response.data) throw new Error(`${source.name}搜索建议缺少结果`);
      const {song, singer, album} = response.data;
      return {
        songs: (song?.itemlist ?? []).map((item) => ({
          ...item,
          api: 'qqMusic' as const,
          sourceName: source.name,
          byline: item.singer,
        })),
        artists: (singer?.itemlist ?? []).map((item) => ({
          ...item,
          api: 'qqMusic' as const,
          sourceName: source.name,
          artwork: item.mid
            ? `https://y.gtimg.cn/music/photo_new/T001R150x150M000${item.mid}.jpg`
            : undefined,
        })),
        albums: (album?.itemlist ?? []).map((item) => ({
          ...item,
          api: 'qqMusic' as const,
          sourceName: source.name,
          byline: item.singer,
          artwork: item.mid
            ? `https://y.gtimg.cn/music/photo_new/T002R150x150M000${item.mid}.jpg`
            : undefined,
        })),
      };
    },
  };
}
