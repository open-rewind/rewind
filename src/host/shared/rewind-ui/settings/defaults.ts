import locales from '../locales';

const labels = locales.SETTINGS;
export const defaultSettings = {
  increasePlayerContrast: {title: locales.INCREASE_PLAYER_CONTRAST, on: false},
  addFavoritesToLibrary: {title: locales.ADD_FAVORITES_TO_LIBRARY, on: false},
  addPlaylistSongsToLibrary: {title: locales.ADD_PLAYLIST_SONGS_TO_LIBRARY, on: false},
  autoSetPlaylistOrder: {title: labels.AUTO_SET_PLAYLIST_ORDER, on: true},
  autoLoadLastPlayedTracks: {title: labels.AUTO_LOAD_LAST_PLAYED_TRACKS, on: false},
  autoErrorNext: {title: labels.AUTO_ERROR_NEXT, on: false},
  recordPlayCount: {title: labels.RECORD_PLAY_COUNT, on: false},
  playWithOthers: {title: labels.PLAY_WITH_OTHERS, on: false},
};

export type Settings = {[K in keyof typeof defaultSettings]: boolean};
