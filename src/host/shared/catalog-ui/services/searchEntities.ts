import {Netease, QQMusic} from './index';
import type {OnlineProvider} from './providers';
import type {SourceCatalog} from '@openrewind/music/catalog';

export type EntityKind = 'playlists' | 'albums' | 'singers' | 'mvs' | 'users';
export interface SearchEntity {
  userId?: string | number;
  nickname?: string;
  avatarUrl?: string;
  signature?: string;
  encrypt_uin?: string;
  fans_title?: string;
  dissid?: string | number;
  albumtype?: string;
  type?: string | number | null;
  albumname?: string;
  albummid?: string;
  singerMID?: string;
  size?: number;
  pubTime?: string;
  albumMID?: string;
  latest_song?: {song_count: number};
  title?: string | null;
  date?: string;
  pic?: string;
  vid?: string | number;
  id?: string | number;
  mid?: string;
  v_id?: string;
  name?: string;
  albumSize?: number;
  img1v1Url?: string;
  alias?: string[];
  singerPic?: string;
  singerName?: string;
  albumNum?: number;
  artist?: {name: string};
  picUrl?: string | null;
  publishTime?: number | string;
  transNames?: string[];
  albumName?: string;
  albumPic?: string;
  publicTime?: string;
  coverImgUrl?: string;
  trackCount?: number;
  creator?: {nickname?: string; name?: string} | null;
  dissname?: string;
  imgurl?: string;
  song_count?: number;
  duration?: number;
  cover?: string;
  mv_name?: string;
  mv_pic_url?: string;
}

const types = {
  users: {netease: 1002, qq: 'user', field: 'userprofiles'},
  playlists: {netease: 1000, qq: 'playlist', field: 'playlists'},
  albums: {netease: 10, qq: 'album', field: 'albums'},
  singers: {netease: 100, qq: 'singer', field: 'artists'},
  mvs: {netease: 1004, qq: 'mv', field: 'mvs'},
} as const;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('搜索响应格式无效');
  return value as Record<string, unknown>;
}

export async function searchEntities(options: {
  query: string;
  api: OnlineProvider;
  kind: EntityKind;
  offset?: number;
  signal?: AbortSignal;
}) {
  if (options.api !== 'netEase' && options.api !== 'qqMusic')
    throw new Error('该音源未提供平台实体搜索');
  const catalog: SourceCatalog =
    options.api === 'netEase' ? {kind: 'netease', api: Netease} : {kind: 'qqmusic', api: QQMusic};
  return searchCatalogEntities(catalog, options);
}

export async function searchCatalogEntities(
  catalog: SourceCatalog,
  {
    query,
    kind,
    offset = 0,
    signal,
  }: {
    query: string;
    kind: EntityKind;
    offset?: number;
    signal?: AbortSignal;
  },
): Promise<{items: SearchEntity[]; offset: number; hasMore: boolean}> {
  const type = types[kind];
  let list: unknown;
  let total: unknown;
  if (catalog.kind === 'netease') {
    const client = signal ? catalog.api.withSignal(signal) : catalog.api;
    const response = record(await client.search({keywords: query, type: type.netease, offset}));
    if (response.code !== 200) throw new Error(`网易云搜索失败（${response.code}）`);
    const result = record(response.result);
    list = result[type.field];
    total =
      result[
        {
          users: 'userprofileCount',
          playlists: 'playlistCount',
          albums: 'albumCount',
          singers: 'artistCount',
          mvs: 'mvCount',
        }[kind]
      ];
    if (total === 0 && list == null) list = [];
  } else {
    const client = signal ? catalog.api.withSignal(signal) : catalog.api;
    const response: unknown =
      kind === 'users'
        ? await client.search_users({keywords: query, page: offset / 30, limit: 30})
        : kind === 'playlists'
          ? await client.search_playlist({keywords: query, page: offset / 30, limit: 30})
          : await client.search({keywords: query, type: types[kind].qq, page: offset / 30 + 1});
    const result =
      kind === 'playlists' || kind === 'users'
        ? record(response)
        : record(record(response)[type.qq]);
    list = result.list;
    total = result.totalnum ?? result.total;
    if (total === 0 && list == null) list = [];
  }
  if (!Array.isArray(list)) throw new Error('搜索响应缺少结果列表');
  const items = list.map((value: unknown) => record(value) as SearchEntity);
  const next =
    catalog.kind === 'qqmusic' ? (Math.floor(offset / 30) + 1) * 30 : offset + items.length;
  return {
    items,
    offset: next,
    hasMore: items.length > 0 && (typeof total === 'number' ? next < total : items.length === 30),
  };
}
