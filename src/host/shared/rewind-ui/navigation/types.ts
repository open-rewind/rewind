import type {RouteProp} from '@react-navigation/native';
import type {AlbumRoute} from '@openrewind/music';
import type {Provider} from '../../catalog-ui/services/providers';
import type {TrackFields, TrackId} from '../../catalog-ui/services/track';
import type {SearchEntity} from '../../catalog-ui/services/searchEntities';
import type {CustomPlaylist, Playlist, NeteaseAccount} from '../storage/models';

export interface UserProfile extends NeteaseAccount {
  userId: TrackId;
  birthday?: number;
  followed?: boolean;
  backgroundUrl?: string | null;
  follows?: number;
  followeds?: number;
  gender?: number;
  city?: number;
  province?: number;
  playlistCount?: number;
  eventCount?: number;
  description?: string;
  userType?: number;
}
export interface PlaylistParams {
  playlist: Playlist;
  api: Provider;
  index?: number;
  subscribed?: boolean;
  isTopList?: boolean;
  isCreatedByMe?: boolean;
  userId?: TrackId;
}
export type AppRoutes = {
  PluginPage: {instance: string; tab: string};
  Home: undefined;
  Skin: undefined;
  About: undefined;
  SearchPage: {text?: string} | undefined;
  TrackLink: {text: string};
  Settings: undefined;
  AudioQuality: undefined;
  MusicHistory: undefined;
  LibraryPlaylists: {create?: boolean; sourceId?: string} | undefined;
  LibrarySongs: {
    category: import('../../../rewind-library/LibrarySongs').LibraryCategory;
    group?: string;
  };
  CustomPlaylist: {playlist: CustomPlaylist; index: number};
  NeteaseLogin: {login?: boolean} | undefined;
  QQMusicLogin: {login?: boolean} | undefined;
  Playlist: PlaylistParams;
  LocalMusic: undefined;
  ArtistPage: {item: SearchEntity & {is_follow?: number}; api: Provider};
  AlbumPage: AlbumRoute;
  Msg: undefined;
  MsgHistory: {item: {fromUser: UserProfile}};
  MusicRecommend: undefined;
  Radio: undefined;
  RadioDetail: {item: {id: TrackId; name?: string; picUrl?: string; category?: string}};
  Charts: undefined;
  HotPlaylist: {category?: string} | undefined;
  CachePage: undefined;
  WebViewPage: {url: string};
  Tip: {url?: string} | undefined;
  Cloud: undefined;
  UserInfo: {userId: TrackId};
  QQUserInfo: SearchEntity;
  FollowPage: {profile: UserProfile};
  LanguagePage: undefined;
  MusicAccounts: undefined;
  MusicSource: {sourceId: string};
  FeaturePage: undefined;
  OrderPage: undefined;
  MusicNotificationPage: undefined;
  CommentPage: {song: TrackFields; api: Provider};
  ListenRecord: {profile: UserProfile};
  PlaylistIntersection: {item?: Playlist} | undefined;
  LyricPage: {id: TrackId; api: Provider; item: TrackFields};
  HappyBirthday: {profile: UserProfile & {birthday: number}};
  SubNewSongs: undefined;
  Video: {mvid: TrackId; api: Provider};
};
export interface ScreenProps<K extends keyof AppRoutes> {
  navigation: Navigation;
  route: RouteProp<AppRoutes, K>;
}
export interface Navigation {
  goBack(): void;
  navigate(...args: NavigateArgs): void;
}
export type SimpleRoute = {
  [K in keyof AppRoutes]: undefined extends AppRoutes[K] ? K : never;
}[keyof AppRoutes];
export type NavigateArgs = {
  [K in keyof AppRoutes]: undefined extends AppRoutes[K]
    ? [name: K, params?: AppRoutes[K]]
    : [name: K, params: AppRoutes[K]];
}[keyof AppRoutes];
