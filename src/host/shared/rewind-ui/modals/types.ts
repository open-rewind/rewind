import type {Provider} from '../../catalog-ui/services/providers';
import type {TrackFields, TrackId} from '../../catalog-ui/services/track';

export interface TrackDetails {
  song: TrackFields;
  api: Provider;
  index?: number;
  playlistId?: TrackId | null;
  isCreatedByMe?: boolean;
  player?: {
    openComments(): void;
    openTimer(): void;
    recordPlay?(): void;
  };
}

export interface ModalEvents {
  LongPressModal: {item: TrackFields};
  DetailModal: TrackDetails;
  CollectModal: {api: Provider} & (
    | {song: TrackFields; data?: never}
    | {song?: never; data: TrackFields[]}
  );
  SavePicModal: {img?: string; song?: string};
  ChangePlaylist: undefined;
  NowPlayingModal: {forceClose: boolean};
}
