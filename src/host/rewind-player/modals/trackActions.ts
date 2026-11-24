import locales from '../../shared/rewind-ui/locales/index';
import type {TrackAction} from './trackCapabilities';
const f: Record<TrackAction, {title: string; needCheck?: boolean}> = {
  queue: {title: locales.ADD_TO_QUEUE},
  collect: {title: locales.ADD_TO_MIX},
  artist: {title: locales.ARTIST, needCheck: true},
  album: {title: locales.ALBUM, needCheck: true},
  comment: {title: locales.COMMENT},
  share: {title: locales.SHARE},
  lyric: {title: locales.LYRIC},
  download: {title: locales.CLONE},
  deleteLocal: {title: locales.DELETE_FROM_LOCAL},
};
export default f;
