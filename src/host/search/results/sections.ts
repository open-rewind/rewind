import locales from '../../shared/rewind-ui/locales';
export const SECTION_NAMES = {
  history: locales.HISTORY,
  artists: locales.ARTIST,
  songs: locales.ARTIST_SONGS,
  albums: locales.ARTIST_ALBUM,
};
export const SECTION_KEYS = {
  songs: 'songs',
  albums: 'albums',
  artists: 'artists',
  history: 'history',
} as const;
export type SectionKey = keyof typeof SECTION_NAMES;
export const SECTIONS = Object.keys(SECTION_NAMES) as SectionKey[];
