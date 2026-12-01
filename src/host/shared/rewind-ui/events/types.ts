import type {OnlineProvider, Provider} from '../../catalog-ui/services/providers';
import type {TrackId} from '../../catalog-ui/services/track';
export interface AppEvents {
  DeleteFromLocal: {trackId: string};
  DeleteFromPlaylist: {api: Provider; trackid: TrackId} | undefined;
  UserLogined: undefined;
  AlbumCollectionChanged: OnlineProvider;
  PlaylistUserChanged: OnlineProvider;
  SettingsChanged: undefined;
  LyricFontSizeChanged: number;
  ChangeBackground: {path: string; opacity: number; blur: boolean};
  PlaylistSetOrder: {api: Provider; index: number};
  SelectedUser: {userId: TrackId; nickname?: string; avatarUrl?: string};
  SetHomeState: {autoSetPlaylistOrder: boolean};
}
