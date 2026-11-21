import {Netease, QQMusic} from './index';
import providers, {isPluginProvider} from './providers';
import {normalizeTrack} from './trackInfo';
import type {OnlineProvider, PluginProvider} from './providers';
import type {DisplayTrack, TrackFields} from './track';
import type {QQSearchCursor} from './qqmusic/search';
export interface SearchOptions {
  query: string;
  api: OnlineProvider | PluginProvider;
  signal?: AbortSignal;
  offset?: number;
  cursor?: QQSearchCursor | string;
}
export interface SearchPage {
  tracks: DisplayTrack[];
  offset: number;
  hasMore: boolean;
  cursor?: QQSearchCursor | string;
}

export async function searchSongs({
  query,
  api,
  offset = 0,
  cursor,
  signal,
}: SearchOptions): Promise<SearchPage> {
  let songs: TrackFields[] | undefined;
  let total: number | undefined;
  if (isPluginProvider(api)) {
    const {searchSource} = await import('../plugins/sources');
    if (cursor !== undefined && typeof cursor !== 'string') throw new Error('无效的音源游标');
    const result = await searchSource(api, query, cursor, signal);
    return {
      tracks: result.songs.map((song) => normalizeTrack(song, api)),
      offset: offset + result.songs.length,
      hasMore: result.cursor !== undefined,
      cursor: result.cursor,
    };
  }
  if (api === providers.netEase) {
    const response = await Netease.cloud_search({keywords: query, offset, limit: 30});
    if (response?.code !== 200)
      throw new Error(`网易云搜索失败（${response?.code ?? '无状态码'}）`);
    songs = response.result?.songs;
    total = response.result?.songCount;
    if (total === 0 && songs == null) songs = [];
  } else if (api === providers.qqMusic) {
    if (typeof cursor === 'string') throw new Error('无效的 QQ 搜索游标');
    const page = await QQMusic.searchSongPage(query, cursor);
    return {
      tracks: page.songs.map((song) => normalizeTrack(song, api)),
      offset: offset + page.songs.length,
      hasMore: page.cursor !== undefined,
      cursor: page.cursor,
    };
  } else throw new Error('不支持的搜索来源：' + api);
  if (!Array.isArray(songs)) throw new Error('搜索响应缺少歌曲列表');
  return {
    tracks: songs.map((song) => normalizeTrack(song, api)),
    offset: offset + songs.length,
    hasMore: total == null ? songs.length === 30 : offset + songs.length < total,
  };
}
