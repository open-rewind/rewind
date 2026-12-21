// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
export type Dispose = () => void | Promise<void>;
import type {CatalogTrackFields} from './catalog';
import type {SourceFavorites} from './favorites';
import type {
  SourceAlbumDetails,
  SourceArtistDetails,
  SourceCollectionFavorite,
  SourceEntities,
  SourceUserDetails,
} from './entities';
export type {FavoriteRequest, SourceFavorites} from './favorites';
export {parseTimedLyrics} from './lyrics';
export type * from './catalog';
export type * from './comments';
export type * from './collections';
export type * from './entities';
export interface TrackRef {
  readonly sourceId: string;
  readonly trackId: string;
}
export interface Track {
  readonly ref: TrackRef;
  readonly title: string;
  readonly artists: readonly string[];
  readonly album?: string;
  readonly durationMs?: number;
  readonly artwork?: string;
  readonly catalogTrack?: CatalogTrackFields;
}
export interface QueueEntry {
  readonly entryId: string;
  readonly track: Track;
  readonly inserted?: boolean;
}
export type RepeatMode = 'off' | 'all' | 'one';
export interface PlaybackMode {
  readonly shuffle: boolean;
  readonly repeat: RepeatMode;
}
export interface QueueContext {
  readonly contextTitle?: string;
  readonly shuffle?: boolean;
}
export interface QueueSnapshot extends PlaybackMode {
  readonly entries: readonly QueueEntry[];
  readonly currentId: string | null;
  readonly order: readonly string[];
  readonly upNext: readonly string[];
  readonly contextTitle?: string;
}
export interface QueueRestore extends PlaybackMode {
  readonly tracks: readonly Track[];
  readonly index: number;
  readonly order?: readonly number[];
  readonly upNext?: readonly number[];
  readonly inserted?: readonly number[];
  readonly contextTitle?: string;
}
export interface Queue {
  snapshot(): QueueSnapshot;
  subscribe(listener: () => void): Dispose;
  replace(tracks: readonly Track[], startIndex?: number, context?: QueueContext): void;
  append(tracks: readonly Track[]): void;
  insertNext(tracks: readonly Track[]): void;
  clear(): void;
  clearUpcoming(): void;
  setShuffle(shuffle: boolean): void;
  setRepeat(repeat: RepeatMode): void;
  restore(queue: QueueRestore): void;
  select(entryId: string): void;
  replaceEntry(entryId: string, track: Track): void;
  remove(entryId: string): void;
  moveUpcoming(entryId: string, target: 'earlier' | 'later' | {toEntryId: string}): void;
  next(): boolean;
  previous(): boolean;
}
export interface PlaybackResource {
  readonly kind: string;
  readonly payload: unknown;
}

export interface AndroidPlaybackEndpoint {
  readonly packageName: string;
  readonly serviceName: string;
}
export type AndroidPlaybackMedia = TrackRef & {
  readonly title: string;
  readonly artists: readonly string[];
  readonly album?: string;
  readonly artwork?: string;
} & (
    | {readonly uri: string; readonly resource?: PlaybackResource}
    | {
        readonly uri?: string;
        readonly resource: PlaybackResource;
      }
  );

/** NativeModules.RewindPlayback。endpoint/media/snapshot 通过 JSON 跨原生边界。 */
export interface AndroidPlaybackBridge {
  readonly packageName: string;
  prepare(id: string, endpoint: string, media: string): Promise<string>;
  play(id: string): Promise<void>;
  pause(id: string): Promise<void>;
  seek(id: string, positionMs: number): Promise<void>;
  snapshot(id: string): Promise<string>;
  release(id: string): Promise<void>;
}
export interface MusicSource {
  readonly supportsQuality?: boolean;
  readonly id: string;
  readonly name: string;
  readonly trackActions?: readonly SourceTrackAction[];
  readonly playlists?: SourcePlaylists;
  readonly favorites?: SourceFavorites;
  readonly entities?: SourceEntities;
  readonly albumDetails?: SourceAlbumDetails;
  readonly artistDetails?: SourceArtistDetails;
  readonly userDetails?: SourceUserDetails;
  entityTracks?(
    kind: 'artist' | 'album',
    id: string,
    options: {signal: AbortSignal},
  ): Promise<readonly Track[]>;
  search(
    query: string,
    options: {signal: AbortSignal; cursor?: string; requestPermission?: boolean},
  ): Promise<{
    tracks: readonly Track[];
    cursor?: string;
  }>;
  resolve(
    trackId: string,
    options: {signal: AbortSignal; quality?: 'standard' | 'high'},
  ): Promise<PlaybackResource>;
  resolveLink?(url: URL, options: {signal: AbortSignal}): Promise<Track | undefined>;
  lyrics?(trackId: string, options: {signal: AbortSignal}): Promise<TrackLyrics>;
}
export interface SourcePlaylist {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  readonly trackCount?: number;
  readonly writable?: boolean;
}
export interface SourcePlaylists {
  list(options: {signal: AbortSignal}): Promise<readonly SourcePlaylist[]>;
  tracks(playlistId: string, options: {signal: AbortSignal}): Promise<readonly Track[]>;
  favorite?: SourceCollectionFavorite;
  create?(title: string, options: {signal: AbortSignal}): Promise<SourcePlaylist>;
  add?(
    playlistId: string,
    tracks: readonly TrackRef[],
    options: {signal: AbortSignal},
  ): Promise<void>;
  remove?(
    playlistId: string,
    tracks: readonly TrackRef[],
    options: {signal: AbortSignal},
  ): Promise<void>;
}
export type SourceTrackAction =
  | 'artist'
  | 'album'
  | 'comment'
  | 'share'
  | 'lyric'
  | 'download'
  | 'deleteLocal';
export interface LocalMediaLibrary {
  recent?(options: {signal: AbortSignal}): Promise<readonly Track[]>;
  artwork(albumId: string, options: {signal: AbortSignal}): Promise<string>;
  remove(trackId: string, options: {signal: AbortSignal}): Promise<boolean>;
}
export interface LyricWord {
  /** 保留分词间的空格和标点。 */
  readonly text: string;
  /** 相对曲目起点的开始时间，单位为毫秒。 */
  readonly startMs: number;
  /** 相对曲目起点的结束时间，单位为毫秒。 */
  readonly endMs: number;
}
export interface LyricRow {
  /** 整行原文，供逐行显示和分享。 */
  readonly txt: string;
  /** 行起点，沿用播放器的秒数。说明行可省略。 */
  readonly total?: number;
  /** 行结束时间，单位为毫秒。 */
  readonly endMs?: number;
  /** 按演唱顺序排列的字词。 */
  readonly words?: readonly LyricWord[];
  /** 与原文对应的译文，可携带独立时间轴。 */
  readonly trans?: LyricRow;
  /** 罗马音注音。 */
  readonly romanization?: string;
  /** 与主唱同时出现的背景人声。 */
  readonly background?: readonly LyricRow[];
  /** 对唱时当前声部的显示方向。 */
  readonly alignment?: 'left' | 'right';
}
export interface TrackLyrics {
  readonly lyric: LyricRow[];
  readonly hasTrans: boolean;
  readonly sourceId?: string;
}
export interface RecordingAlternatives {
  readonly candidates: readonly Track[];
  readonly failures: readonly {sourceId: string; message: string}[];
}
export interface CrossSourceMatching {
  alternatives(track: Track, options?: {signal: AbortSignal}): Promise<RecordingAlternatives>;
  lyrics(
    track: CatalogTrackFields,
    options: {signal: AbortSignal; provider?: 'lrclib'},
  ): Promise<TrackLyrics>;
  localMatches(
    tracks: readonly CatalogTrackFields[],
    options: {signal: AbortSignal},
  ): Promise<readonly (string | undefined)[]>;
}
export interface PersonalRadio {
  load(signal?: AbortSignal): Promise<void>;
  toggle(): void;
}
export interface PlaybackStatistics {
  readonly sourceId: string;
  record(track: Track): Promise<void>;
}
export interface SessionSnapshot {
  readonly status: 'ready' | 'playing' | 'paused' | 'ended' | 'error';
  readonly positionMs: number;
  readonly durationMs?: number;
  readonly error?: string;
}
export interface PlaybackSession {
  snapshot(): SessionSnapshot;
  subscribe(listener: () => void): Dispose;
  play(): void | Promise<void>;
  pause(): void | Promise<void>;
  seek(positionMs: number): void | Promise<void>;
  dispose(): void | Promise<void>;
}
export interface PlaybackBackend {
  readonly id: string;
  readonly name: string;
  supports(kind: string): boolean;
  prepare(
    resource: PlaybackResource,
    options: {signal: AbortSignal; track: Track},
  ): Promise<PlaybackSession>;
}
export interface Registry<T extends {readonly id: string}> {
  register<U extends T>(value: U): Dispose;
  list(): readonly T[];
  get(id: string): T | undefined;
  subscribe(listener: () => void): Dispose;
}
export interface MusicAccountProfile {
  readonly userId: string | number;
  readonly nickname?: string;
  readonly avatarUrl?: string;
}
export interface MusicAccountState {
  readonly loginProfile?: MusicAccountProfile;
}
export interface MusicAccount {
  readonly id: string;
  readonly page: string;
  subscribe(listener: () => void): () => void;
  snapshot(): Readonly<MusicAccountState>;
}
export type PlaybackRestriction = 'authorization' | 'preview' | 'source-disabled';

export class PlaybackSourceError extends Error {
  constructor(
    readonly restriction: PlaybackRestriction,
    message: string,
  ) {
    super(message);
  }
}

export interface PlaybackSnapshot {
  readonly missingBackendFor?: string;
  readonly sleepAtEnd?: boolean;
  readonly status: 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'unavailable' | 'error';
  readonly entry: QueueEntry | null;
  readonly positionMs: number;
  readonly durationMs?: number;
  readonly backendId?: string;
  readonly quality?: 'standard' | 'high';
  readonly offline?: boolean;
  readonly error?: string;
  readonly restriction?: PlaybackRestriction;
}
export interface Playback {
  snapshot(): PlaybackSnapshot;
  subscribe(listener: () => void): Dispose;
  onEnded(
    handler: (entry: QueueEntry, options: {signal: AbortSignal}) => boolean | Promise<boolean>,
  ): Dispose;
  playTrack(track: Track): Promise<void>;
  switchSource(entryId: string, track: Track): Promise<boolean>;
  failureFor(ref: TrackRef): string | undefined;
  play(): Promise<void>;
  setSleepAtEnd(enabled: boolean): void;
  setQuality(quality: 'standard' | 'high'): Promise<void>;
  prepare(positionMs?: number): Promise<void>;
  stop(): Promise<void>;
  pause(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
}
export interface HistoryEntry {
  readonly track: Track;
  readonly playedAt: number;
  readonly contextTitle?: string;
}
export interface PlaybackCheckpoint extends QueueRestore {
  readonly positionMs: number;
}
export interface ListeningHistory {
  snapshot(): readonly HistoryEntry[];
  subscribe(listener: () => void): Dispose;
  record(track: Track): Promise<void>;
  remove(refs: readonly TrackRef[]): Promise<void>;
  clear(): Promise<void>;
  last(sourceId: string): Track | undefined;
  checkpoint(): PlaybackCheckpoint | null;
  saveProgress(positionMs?: number): Promise<void>;
  restore(): Promise<void>;
}
export interface Playlist {
  readonly id: string;
  readonly title: string;
  readonly artwork?: string;
  readonly tracks: readonly Track[];
}
export interface PlaylistCollection {
  snapshot(): readonly Playlist[];
  subscribe(listener: () => void): Dispose;
  create(title: string, artwork?: string): Promise<Playlist>;
  replace(playlists: readonly (Omit<Playlist, 'id'> & {id?: string})[]): Promise<void>;
  remove(id: string): Promise<void>;
  add(id: string, tracks: Track | readonly Track[], position?: 'start' | 'end'): Promise<void>;
  removeTrack(id: string, tracks: Track | readonly Track[]): Promise<void>;
  replaceTrack(id: string, previous: TrackRef, next: Track): Promise<void>;
  moveTrack(id: string, track: TrackRef, offset: -1 | 1): Promise<void>;
  canPlay(): boolean;
  play(id: string, index: number): Promise<void>;
}
declare module 'cordis' {
  interface Context {
    catalogAccounts: Registry<MusicAccount>;
    sources: Registry<MusicSource>;
    localMedia: LocalMediaLibrary;
    crossSource: CrossSourceMatching;
    personalRadio: PersonalRadio;
    playbackStatistics: PlaybackStatistics;
    backends: Registry<PlaybackBackend>;
    queue: Queue;
    playback: Playback;
    history: ListeningHistory;
    playlists: PlaylistCollection;
  }
}
