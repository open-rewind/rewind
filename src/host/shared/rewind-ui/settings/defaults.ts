import locales from '../locales';

const labels = locales.SETTINGS;
export const defaultSettings = {
  lyricon: {title: locales.LYRICON_OUTPUT, on: false},
  matchDeviceLyrics: {title: '自动为设备歌曲查找在线歌词', on: false},
  increasePlayerContrast: {title: locales.INCREASE_PLAYER_CONTRAST, on: false},
  addPlaylistSongsToLibrary: {title: locales.ADD_PLAYLIST_SONGS_TO_LIBRARY, on: false},
  autoSetPlaylistOrder: {title: labels.AUTO_SET_PLAYLIST_ORDER, on: true},
  autoLoadLastPlayedTracks: {title: labels.AUTO_LOAD_LAST_PLAYED_TRACKS, on: false},
  autoErrorNext: {title: labels.AUTO_ERROR_NEXT, on: false},
  recordPlayCount: {title: labels.RECORD_PLAY_COUNT, on: false},
  playWithOthers: {title: labels.PLAY_WITH_OTHERS, on: false},
};

export type Settings = {[K in keyof typeof defaultSettings]: boolean};
