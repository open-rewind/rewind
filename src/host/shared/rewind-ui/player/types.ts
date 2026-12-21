import type {Provider} from '../../catalog-ui/services/providers';
import type {TrackFields} from '../../catalog-ui/services/track';
import type {Artist, TrackId} from '../../catalog-ui/services/track';
import type {Settings} from '../settings/defaults';
import type {LyricRow} from '../utils/parseLyric';
import type {Context} from '@openrewind/core';
import type {PlaybackMode, PlaybackRestriction} from '@openrewind/music';

export interface SongInfo {
  song?: string | null;
  singer?: Artist[] | string | null;
  uid?: TrackId;
}
export interface QueueSnapshot {
  tracks: readonly TrackFields[];
  songItem: TrackFields | null;
  playingIndex: number | null;
  api: Provider | null;
  songItemInfo: SongInfo;
}
export type QueueUpdate =
  | Partial<QueueSnapshot>
  | ((current: QueueSnapshot) => Partial<QueueSnapshot>);
export function isActiveQueue<
  T extends Pick<QueueSnapshot, 'tracks' | 'songItem' | 'api' | 'playingIndex'>,
>(queue: T): queue is T & ActiveQueue {
  return queue.songItem !== null && queue.api !== null && queue.playingIndex !== null;
}
export interface PlayerProps extends QueueSnapshot {
  ctx: Context;
  settings: Settings;
  bottomInset?: number;
  onMiniHeightChange?(height: number): void;
  onExpandedChange?(expanded: boolean): void;
  showMiniPlayer?: boolean;
  light?: boolean;
  lyric: LyricRow[] | null;
  hasTrans: boolean;
  lyricSourceId?: string;
  setLyric(
    lyric: LyricRow[] | null,
    hasTrans: boolean,
    sourceId?: string,
    notice?: PlayerState['lyricNotice'],
  ): void;
  setDisplayNowPlaying(show: boolean): void;
  displayNowPlaying: boolean;
  queueView: React.ReactNode;
  onQueueBack(): void;
}
export interface PlayerState extends PlaybackMode {
  url: string;
  playState: PlayState;
  duration: number;
  expanded: boolean;
  overlay?: 'comments' | 'provenance' | 'switch' | 'timer';
  commentCount?: number;
  queueFeedback?: string;
  showLyric: boolean;
  lyricNotice?: 'request' | 'network' | 'error' | 'lrclib-error';
  loadState: 'loading' | 'ready' | 'failed';
  playbackError?: string;
  missingBackendFor?: string;
  restriction?: PlaybackRestriction;
  quality?: 'standard' | 'high';
  backendId?: string;
  offline?: boolean;
  sleepUntil?: number;
  sleepAtEnd?: boolean;
  showTrans: boolean;
  previousIndex: number;
  nextIndex: number;
  isFM: boolean;
  lyricFontSize: number;
  isBackground: boolean;
  hidePlayer?: boolean;
}

export type PlayState = 'playing' | 'paused';
export interface QueueSelection {
  song: TrackFields;
  data: readonly TrackFields[];
  index: number;
  api: Provider;
  type?: 'insert' | 'ChangePlaylist';
  pid?: string | number;
  restore?: boolean;
}
export type PlaybackCommand = QueueSelection | {type: 'clearPlayingList'};
export interface ActiveQueue {
  tracks: readonly TrackFields[];
  songItem: TrackFields;
  playingIndex: number;
  api: Provider;
}
export interface EmptyQueue {
  tracks: readonly TrackFields[];
  songItem: null;
  playingIndex: null;
  api: null;
}
export type QueueState = ActiveQueue | EmptyQueue;
