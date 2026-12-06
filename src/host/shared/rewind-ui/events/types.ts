import type {OnlineProvider, Provider} from '../../catalog-ui/services/providers';
export interface AppEvents {
  FavoriteChanged: {sourceId: string; accountId: string; trackId: string; liked: boolean};
  SourcePlaylistChanged: {sourceId: string; playlistId: string};
  DeleteFromLocal: {trackId: string};
  UserLogined: OnlineProvider;
  AlbumCollectionChanged: {sourceId: string; accountId: string; albumId: string; liked: boolean};
  ArtistCollectionChanged: string;
  SettingsChanged: undefined;
  LyricFontSizeChanged: number;
  ChangeBackground: {path: string; opacity: number; blur: boolean};
  PlaylistSetOrder: {api: Provider; index: number};
  SetHomeState: {autoSetPlaylistOrder: boolean};
}
