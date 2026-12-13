import locales from '../../shared/rewind-ui/locales/index';
import type {TrackAction} from './trackCapabilities';
const f: Record<TrackAction, {title: string; icon: string; needCheck?: boolean}> = {
  queue: {title: locales.ADD_TO_QUEUE, icon: 'skip-next'},
  collect: {title: locales.ADD_TO_MIX, icon: 'playlist-plus'},
  artist: {title: locales.ARTIST, icon: 'account-music', needCheck: true},
  album: {title: locales.ALBUM, icon: 'album'},
  comment: {title: locales.COMMENT, icon: 'comment-text-outline'},
  share: {title: locales.SHARE_SONG, icon: 'share-variant-outline'},
  lyric: {title: locales.SHARE_LYRICS, icon: 'text-box-outline'},
  deleteLocal: {title: locales.DELETE_FROM_LOCAL, icon: 'delete-outline'},
};
export default f;
