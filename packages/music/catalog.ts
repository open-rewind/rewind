// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type * as z from 'zod/mini';
import type {responses as netease} from './catalog/netease-responses';
import type {responses as qqmusic, qqTrack} from './catalog/qqmusic-responses';
import type {TrackFields, TrackId} from './catalog/track';

export * as CatalogSchemas from './catalog/schemas';
export * as NeteaseResponses from './catalog/netease-responses';
export * as QQMusicResponses from './catalog/qqmusic-responses';
export type {TrackFields as CatalogTrackFields, TrackId as CatalogTrackId} from './catalog/track';

type NetResult<K extends keyof typeof netease> = z.output<(typeof netease)[K]>;
type NetMethod<K extends keyof typeof netease, A extends unknown[] = []> = (
  ...args: A
) => Promise<NetResult<K>>;
type NetOptional<K extends keyof typeof netease, A extends unknown[]> = (
  ...args: A
) => Promise<NetResult<K>> | undefined;
type SearchRequest = {keywords: string; type?: number; limit?: number; offset?: number};
type AudioRequest = {id?: TrackId; ids?: TrackId[]; br?: number};
type CommentRequest = {id: TrackId; limit?: number; offset?: number};
type FollowRequest = {id: TrackId; op?: 'sub' | 'unsub'};
type PageRequest = {offset?: number; limit?: number};
type SubscribeRequest = {id: TrackId; op?: 'subscribe' | 'unsubscribe'};

/** 网易云目录协议。认证和平台字段解释由实现该协议的音源负责。 */
export interface NeteaseCatalog {
  /** 绑定调用方生命周期；取消此信号不会停用音源或其他调用方。 */
  withSignal(signal: AbortSignal): NeteaseCatalog;
  login_out: NetMethod<'login_out'>;
  login_refresh: NetMethod<'login_refresh'>;
  login_qr_key: NetMethod<'login_qr_key'>;
  login_qr_check: NetMethod<'login_qr_check', [key: string]>;
  login_status: NetMethod<'login_status'>;
  acceptWebSession: NetMethod<'login_status'>;
  daily_signin: NetMethod<'daily_signin', [type?: number]>;
  user_playlist: NetMethod<'user_playlist', [userId: TrackId]>;
  playlist_create: NetMethod<'playlist_create', [name: string]>;
  user_detail: NetMethod<'user_detail', [userId: TrackId]>;
  user_follows: NetMethod<'user_follows', [userId: TrackId, offset?: number, limit?: number]>;
  user_followeds: NetMethod<'user_followeds', [userId: TrackId, offset?: number, limit?: number]>;
  likelist: NetMethod<'likelist', [userId?: TrackId]>;
  like: NetMethod<'like', [options: {id: TrackId; isLike?: boolean}]>;
  msg: NetMethod<'msg'>;
  msg_history: NetMethod<'msg_history', [options: {userId: TrackId; offset?: number}]>;
  sublist_artist: NetMethod<'sublist_artist', [options: PageRequest]>;
  sublist_album: NetMethod<'sublist_album', [options: PageRequest]>;
  subcount: NetMethod<'subcount'>;
  sublist_artist_add: NetOptional<'sublist_artist_add', [options: FollowRequest]>;
  sublist_album_add: NetOptional<'sublist_album_add', [options: FollowRequest]>;
  cloud: NetMethod<'cloud', [limit?: number, offset?: number]>;
  listen_record: NetMethod<'listen_record', [userId: TrackId, type?: number]>;
  follow_user(options: {
    uid: TrackId;
    type?: number;
  }): Promise<NetResult<'follow_user'> | undefined>;
  profile: NetMethod<'profile', [userId: TrackId]>;
  search: NetMethod<'search', [options: SearchRequest]>;
  cloud_search: NetMethod<'cloud_search', [options: SearchRequest]>;
  search_suggest: NetMethod<'search_suggest', [query: string]>;
  artist: NetOptional<'artist', [id: TrackId]>;
  artist_album: NetMethod<'artist_album', [id: TrackId]>;
  artist_mv: NetMethod<'artist_mv', [id: TrackId]>;
  album: NetMethod<'album', [id: TrackId]>;
  charts: NetMethod<'charts'>;
  song_detail(tracks: {id: TrackId}[]): Promise<{songs: TrackFields[]} | undefined>;
  musicUrl: NetMethod<'musicUrl', [options: AudioRequest]>;
  freeMusicUrl: NetMethod<'freeMusicUrl', [options: AudioRequest]>;
  lyric: NetMethod<'lyric', [id: TrackId]>;
  mv: NetMethod<'mv', [id: TrackId]>;
  play_count: NetMethod<'play_count', [id: TrackId, sourceId: TrackId | undefined, time: number]>;
  imgID2url(imageId: string, size?: number): string | undefined;
  playlist_detail(
    id: TrackId,
    loadAll?: boolean,
  ): Promise<
    NetResult<'playlist_detail'> & {
      moreFunc?: () => Promise<{songs: TrackFields[]} | undefined>;
    }
  >;
  playlist_tracks: NetMethod<
    'playlist_tracks',
    [options: {op?: 'add' | 'del'; pid: TrackId; tracks: TrackId | TrackId[]}]
  >;
  playlist_catalogue: NetMethod<'playlist_catalogue'>;
  playlist_category: NetMethod<'playlist_category'>;
  topPlaylist: NetMethod<
    'topPlaylist',
    [options: {category?: string; offset?: number; order?: string; limit?: number}]
  >;
  subscribe_playlist(
    options: SubscribeRequest,
  ): Promise<NetResult<'subscribe_playlist'> | undefined>;
  readonly playlist_category_names: readonly {name: string}[];
  recommend_songs(): Promise<NetResult<'recommend_songs'> & {recommend: TrackFields[] | undefined}>;
  recommend_dislike: NetMethod<
    'recommend_dislike',
    [options: {id: TrackId; type?: 'song' | 'playlist'}]
  >;
  recommend_playlists: NetMethod<'recommend_playlists'>;
  personal_fm: NetMethod<'personal_fm'>;
  radio_category: NetMethod<'radio_category'>;
  radio_sublist: NetMethod<'radio_sublist'>;
  radio_detail: NetMethod<
    'radio_detail',
    [options: {id: TrackId; offset?: number; limit?: number; asc?: boolean | number}]
  >;
  radio_hot: NetMethod<'radio_hot', [offset?: number, limit?: number]>;
  heart_mode: NetMethod<'heart_mode', [options: {songId: TrackId; playlistId: TrackId}]>;
  sub_new_songs: NetMethod<'sub_new_songs', [limit?: number]>;
  sub_new_mv: NetMethod<'sub_new_mv', [limit?: number]>;
  comment: NetOptional<'comment', [options: CommentRequest]>;
  comment_radio: NetMethod<'comment_radio', [options: CommentRequest]>;
  comment_add: NetMethod<'comment_add', [options: {id: TrackId; text: string; radio?: boolean}]>;
}

export interface QQSession {
  cookies: string;
  musicId: string;
  musicKey: string;
  token: number;
  loginType: number;
}
export interface QQSearchCursor {
  searchId: string;
  page: number;
  start: Record<string, unknown>;
}
export interface CatalogLyricLine {
  min: number;
  sec: number;
  ms: number;
  txt: string;
  dis: boolean;
  total: number;
  trans?: CatalogLyricLine;
}
type QQResult<K extends keyof typeof qqmusic> = z.output<(typeof qqmusic)[K]>;
type QQSong = z.output<typeof qqTrack>;
type QQAccountRequest = {userId: TrackId; cookies: string};
type QQCollectionRequest = QQAccountRequest & {offset?: number; limit?: number};
type QQVideoFile = {format_id: number; host: string; filename: string; vid: TrackId};

/** QQ 音乐目录协议；音乐会话与普通 QQ 身份信息分开。 */
export interface QQMusicCatalog {
  favoriteStatus(mid: string): Promise<boolean>;
  favoriteSongs(offset: number): Promise<{songs: QQSong[]; next?: number}>;
  ownedPlaylists(): Promise<
    readonly {id: string; dirId: number; title: string; artwork?: string; trackCount?: number}[]
  >;
  createPlaylist(title: string): Promise<{id: string; title: string}>;
  /** 绑定调用方生命周期；账号状态仍由音源实例统一维护。 */
  withSignal(signal: AbortSignal): QQMusicCatalog;
  readonly searchTypeMap: {
    song: number;
    singer: number;
    album: number;
    playlist: number;
    mv: number;
  };
  getMusicUrl(mid: string, highQuality?: boolean, track?: TrackFields): Promise<string>;
  searchSong(query: string): Promise<QQSong[]>;
  searchSongPage(
    query: string,
    cursor?: QQSearchCursor,
  ): Promise<{songs: QQSong[]; cursor?: QQSearchCursor}>;
  user_subed_artist(options: PageRequest): Promise<{
    items: {mid: string; name: string; pic?: string; is_follow: 1}[];
    hasMore: boolean;
  }>;
  user_subed_album(
    options: QQCollectionRequest,
  ):
    | Promise<NonNullable<NonNullable<QQResult<'user_subed_album'>['data']>['albumlist']>>
    | undefined;
  like_artist(
    options: QQAccountRequest & {mid: string; isLike?: boolean},
  ): Promise<QQResult<'like_artist'>>;
  search(options: {
    keywords: string;
    page?: number;
    type?: 'song' | 'singer' | 'album' | 'playlist' | 'mv';
  }):
    | Promise<NonNullable<NonNullable<NonNullable<QQResult<'search'>['data']>['data']>['body']>>
    | undefined;
  search_playlist(options: {
    keywords: string;
    page?: number;
    limit?: number;
  }): Promise<QQResult<'search_playlist'>['data']> | undefined;
  artist_song(
    mid: string,
  ): Promise<NonNullable<QQResult<'artist_song'>['songList']['data']['songList']>> | undefined;
  artist_mv(mid: TrackId): Promise<QQResult<'artist_mv'>['data']['list']> | undefined;
  album(mid: TrackId): Promise<QQResult<'album'>['data']['list']> | undefined;
  album_song(mid: TrackId): Promise<QQResult<'album_song'>['data']> | undefined;
  profile(userId: TrackId, cookies?: string): Promise<QQResult<'profile'>['data']> | undefined;
  user_created_list(
    userId: TrackId,
  ): Promise<QQResult<'user_created_list'>['data']['cdlist']> | undefined;
  disslist(options: {
    id: TrackId;
    qq?: TrackId;
  }): Promise<NonNullable<QQResult<'disslist'>['cdlist']>> | undefined;
  addToDir(options: {
    songmid: string;
    dirid: TrackId;
    op?: number;
    qq?: TrackId;
    cookies: string;
  }): Promise<QQResult<'addToDir'>> | undefined;
  song_comments(options: {
    songid: TrackId;
    pagesize?: number;
    pagenum?: number;
  }): Promise<Pick<QQResult<'song_comments'>, 'comment' | 'hot_comment'> | undefined> | undefined;
  like(options: {
    songmid: string;
    qq: TrackId;
    cookies?: string;
  }): Promise<QQResult<'like'>> | undefined;
  dislike(options: {
    id: TrackId;
    qq: TrackId;
    dirid?: TrackId;
    cookies?: string;
  }): Promise<QQResult<'dislike'>> | undefined;
  subscribe_playlist(
    options: SubscribeRequest,
  ): Promise<QQResult<'subscribe_playlist'>> | undefined;
  search_suggest(query: string): Promise<QQResult<'search_suggest'>> | undefined;
  getLyric(id: TrackId): Promise<{lyric: CatalogLyricLine[]; trans: CatalogLyricLine[]}>;
  getMV(id: TrackId): Promise<string | null>;
  getMVUrl(host: string, formatId: number, vid: TrackId, filename: string): Promise<string>;
  getMVFiles(vid: TrackId): Promise<QQVideoFile[]>;
  getCookie(name: string, cookies: string): string | undefined;
  getSession(): Promise<QQSession>;
  getWebSession(): Promise<QQSession>;
  parseSession(cookies: string): QQSession;
  acceptWebSession(cookies?: string): Promise<QQSession>;
  logout(): Promise<void>;
}

export type SourceCatalog =
  | {readonly kind: 'netease'; readonly api: NeteaseCatalog}
  | {readonly kind: 'qqmusic'; readonly api: QQMusicCatalog};
