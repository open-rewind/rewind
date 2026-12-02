import type {OnlineProvider, Provider} from '../../catalog-ui/services/providers';
import type {TrackId} from '../../catalog-ui/services/track';
export interface AppEvents {
  SourcePlaylistChanged: {sourceId: string; playlistId: string};
  DeleteFromLocal: {trackId: string};
  DeleteFromPlaylist: {api: Provider; trackid: TrackId} | undefined;
  UserLogined: OnlineProvider;
  AlbumCollectionChanged: OnlineProvider;
  SettingsChanged: undefined;
  LyricFontSizeChanged: number;
  ChangeBackground: {path: string; opacity: number; blur: boolean};
  PlaylistSetOrder: {api: Provider; index: number};
  SetHomeState: {autoSetPlaylistOrder: boolean};
}
