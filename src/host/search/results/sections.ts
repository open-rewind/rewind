import zh_CN from '../../shared/rewind-ui/locales/zh_CN';
export const SECTION_NAMES = {
  songs: zh_CN.ARTIST_SONGS,
  albums: zh_CN.ARTIST_ALBUM,
  artists: zh_CN.ARTIST,
  history: zh_CN.HISTORY,
};
export const SECTION_KEYS = {
  songs: 'songs',
  albums: 'albums',
  artists: 'artists',
  history: 'history',
} as const;
export type SectionKey = keyof typeof SECTION_NAMES;
export const SECTIONS = Object.keys(SECTION_NAMES) as SectionKey[];
