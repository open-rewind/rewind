import {jest} from '@jest/globals';
import {displayColors} from '../../theme/artworkColors';
const open = jest.fn();
jest.unstable_mockModule('../../locales', () => ({default: {MORE_ACTIONS: '更多操作'}}));
jest.unstable_mockModule('../../modals/commands', () => ({showTrackActions: open}));
jest.unstable_mockModule('../../components/Text', () => ({default: undefined}));
jest.unstable_mockModule('../../components/TouchableScale', () => ({default: undefined}));
jest.unstable_mockModule('../../components/Icon', () => ({default: undefined}));
jest.unstable_mockModule('../../components/Artwork', () => ({default: undefined}));
jest.unstable_mockModule('../../utils/index', () => ({
  parseArtist: (value: string) => value,
}));
jest.unstable_mockModule('../../theme/constants', () => ({
  ITEM_HEIGHT: 70,
  COLORS: {secondary: '#aaa'},
  palette: {text: '#fff', secondaryText: '#aaa', accent: '#ddd'},
}));
jest.unstable_mockModule('react-native', () => ({
  TouchableNativeFeedback: 'TouchableNativeFeedback',
  TouchableOpacity: 'TouchableOpacity',
  View: 'View',
  Image: 'Image',
  useColorScheme: () => 'light',
  StyleSheet: {create: <T>(value: T) => value},
}));
const {default: SongRow} = await import('./SongRow');
test('歌曲行执行页面提供的长按操作，其余歌曲沿用详情长按入口', () => {
  const onLongPress = jest.fn();
  const song = {id: 1};
  new SongRow({songItem: song, onLongPress}).onLongPress();
  expect(onLongPress).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  new SongRow({songItem: song}).onLongPress();
  expect(open).toHaveBeenCalledWith({item: song});
});

test('SongRow 渲染辅助分支时不触发 Hook 调用', () => {
  for (const light of [true, false]) {
    const row = new SongRow({
      index: 0,
      song: 'Pink + White',
      singer: 'Frank Ocean',
      album: '3:04',
      showRank: true,
      lastRank: 1,
    });
    row.context = displayColors(light);
    expect(() => row.render()).not.toThrow();
  }
});
