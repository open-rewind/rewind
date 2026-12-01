import {jest} from '@jest/globals';
import {displayColors} from '../rewind-ui/theme/artworkColors';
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
jest.unstable_mockModule('../rewind-ui/components/Text', () => ({default: undefined}));
jest.unstable_mockModule('./CollectionHeader', () => ({
  CollectionOverview: undefined,
  useCollectionArtwork: jest.fn(),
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
test('专辑总时长分别读取网易云毫秒与 QQ 秒数', () => {
  const page = new AlbumPage({
    route: {key: 'album', name: 'AlbumPage', params: {item: {id: 1}, api: 'qqMusic'}},
    navigation: {goBack() {}, navigate() {}},
  });
  page.state = {...page.state, api: 'qqMusic'};
  expect(page.getDurationSum([{interval: 120}, {interval: 65}])).toBe(185);
  page.state = {...page.state, api: 'netEase'};
  expect(page.getDurationSum([{duration: 9000}, {duration: 1000}])).toBe(10);
});

test('专辑状态栏安全区与封面渐变共用同一首色', () => {
  const page = new AlbumPage({
    route: {key: 'album', name: 'AlbumPage', params: {item: {id: 1}, api: 'netEase'}},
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
