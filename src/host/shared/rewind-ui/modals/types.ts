import type {Track} from '@openrewind/music';
import type {Provider} from '../../catalog-ui/services/providers';
import type {TrackFields} from '../../catalog-ui/services/track';

export interface TrackDetails {
  song: TrackFields;
  api: Provider;
  index?: number;
  artistPicker?: boolean;
  shareLyricIndex?: number;
  removeFromPlaylist?(): Promise<void>;
  replaceInPlaylist?(track: Track): Promise<void>;
  player?: {
    openComments(): void;
    openTimer(): void;
    recordPlay?(): void;
  };
}

export interface ModalEvents {
  LongPressModal: {item: TrackFields};
  DetailModal: TrackDetails;
  CollectModal:
    | {tracks: readonly Track[]}
    | ({api: Provider} & ({song: TrackFields; data?: never} | {song?: never; data: TrackFields[]}));
  SavePicModal: {img?: string; song?: string};
  ChangePlaylist: undefined;
  NowPlayingModal: {forceClose: boolean};
}
