import type {Provider} from '../../catalog-ui/services/providers';
import type {TrackFields, TrackId} from '../../catalog-ui/services/track';
import type {SearchEntity} from '../../catalog-ui/services/searchEntities';

export interface NeteaseAccount {
  userId?: TrackId;
  avatarUrl?: string;
  nickname?: string;
  signature?: string;
}
export interface QQAccount {
  userId?: TrackId;
  avatarUrl?: string;
  nickname?: string;
}
export interface QQProfile {
  uin?: TrackId;
  headpic?: string;
  nick?: string;
}
export interface Accounts {
  netEase?: NeteaseAccount;
  qqMusic?: QQAccount;
}
export interface Playlist extends SearchEntity {
  userId?: TrackId;
  copywriter?: string;
  creator?: {name?: string; nickname?: string; userId?: TrackId; avatarUrl?: string} | null;
  subtitle?: string;
  playCount?: number;
  api?: Provider;
  dissid?: TrackId;
  dirid?: TrackId;
  title?: string | null;
  picurl?: string;
  songnum?: number;
  logo?: string;
  tracks?: TrackFields[] | null;
}
export type ProviderPlaylists = Partial<Record<Provider, Playlist[]>>;
export interface PlaylistCache {
  id: TrackId;
  name: string;
  tracks: TrackFields[];
}
export interface CustomPlaylist {
  id: string;
  title: string;
  img?: string;
  tracks: TrackFields[];
}
export interface PlaylistDocument {
  playlists: CustomPlaylist[];
}
export interface SavedQueue {
  tracks: readonly TrackFields[];
  index: number;
  api: Provider;
}
export interface SearchHistoryEntry {
  text: string;
  api: Provider;
}
