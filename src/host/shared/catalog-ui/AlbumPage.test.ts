import {jest} from '@jest/globals';
import {displayColors} from '../rewind-ui/theme/artworkColors';
import type {MusicSource, SourceAlbumDetails} from '@openrewind/music';
const read = jest.fn<SourceAlbumDetails['read']>();
const source: MusicSource = {
  id: 'org.openrewind.qqmusic',
  name: 'QQ 音乐',
  albumDetails: {read},
  search: async () => ({tracks: []}),
  resolve: async () => {
    throw new Error('此回归不播放');
  },
};
jest.unstable_mockModule('react-native', () => ({
  Animated: {Value: class {}},
  Pressable: undefined,
  View: undefined,
  StyleSheet: {create: <T>(value: T) => value},
}));
jest.unstable_mockModule('../rewind-ui/components/index', () => ({}));
jest.unstable_mockModule('../rewind-ui/features/tracks/SwipeTrackRow', () => ({
  SwipeTrackRow: undefined,
}));
jest.unstable_mockModule('./album/AlbumDownload', () => ({default: undefined}));
jest.unstable_mockModule('./album/AlbumFavorite', () => ({default: undefined}));
jest.unstable_mockModule('./SourceMark', () => ({default: undefined}));
jest.unstable_mockModule('../../rewind-library/CollectionFavorite', () => ({default: undefined}));
jest.unstable_mockModule('../rewind-ui/components/Text', () => ({default: undefined}));
jest.unstable_mockModule('./CollectionHeader', () => ({
  CollectionOverview: undefined,
  CollectionSurface: jest.fn(),
}));
jest.unstable_mockModule('../rewind-ui/native/toast', () => ({toast() {}}));
jest.unstable_mockModule('@react-native-clipboard/clipboard', () => ({default: {}}));
jest.unstable_mockModule('../rewind-ui/theme/constants', () => ({palette: {}}));
jest.unstable_mockModule('../rewind-ui/locales/index', () => ({default: {}}));
jest.unstable_mockModule('./services/index', () => ({}));
jest.unstable_mockModule('../rewind-ui/events/index', () => ({emitter: {emit() {}}}));
jest.unstable_mockModule('../rewind-ui/utils/index', () => ({}));
jest.unstable_mockModule('../rewind-ui/player/videoActions', () => ({default: {}}));
jest.unstable_mockModule('../rewind-ui/features/tracks/OverflowMenu', () => ({
  default: undefined,
}));
jest.unstable_mockModule('./album/AlbumCredits', () => ({default: undefined}));
const {default: AlbumPage} = await import('./AlbumPage');
test('专辑以音源曲目标识和统一时长显示曲目', async () => {
  read.mockResolvedValue({
    title: 'YOUNG',
    tracks: [
      {
        ref: {sourceId: 'org.openrewind.qqmusic', trackId: 'first'},
        title: 'YOUNG',
        artists: [],
        durationMs: 120000,
      },
      {
        ref: {sourceId: 'org.openrewind.qqmusic', trackId: 'second'},
        title: '蒙着眼',
        artists: [],
        durationMs: 65000,
      },
    ],
  });
  const page = new AlbumPage({
    source,
    route: {key: 'album', name: 'AlbumPage', params: {sourceId: source.id, id: 'album'}},
    navigation: {goBack() {}, navigate() {}},
  });
  jest.spyOn(page, 'setState').mockImplementation((update) => Object.assign(page.state, update));
  await page.getAlbum();
  expect(read).toHaveBeenCalledWith('album', expect.any(AbortSignal));
  expect(page.state).toMatchObject({title: 'YOUNG', duration: 185, loaded: true});
  expect(page.state.data.map((track) => track.sourceRef?.trackId)).toEqual(['first', 'second']);
});

test('专辑状态栏安全区与封面渐变共用同一首色', () => {
  const page = new AlbumPage({
    route: {
      key: 'album',
      name: 'AlbumPage',
      params: {sourceId: 'org.openrewind.netease', id: '1'},
    },
    navigation: {goBack() {}, navigate() {}},
  });
  for (const colors of [
    {top: '#c8d8db', base: '#fcfcfd', controls: displayColors(true), onArtworkLoad() {}},
    {top: '#2d4245', base: '#101012', controls: displayColors(false), onArtworkLoad() {}},
  ]) {
    const header = page.renderHeader(colors);
    expect(header.props.colors).toBe(colors);
    expect(page.renderPage(colors).props.headerStyle).toEqual({
      backgroundColor: colors.top,
      borderBottomWidth: 0,
    });
  }
});
