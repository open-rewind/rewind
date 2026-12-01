import {jest} from '@jest/globals';
const document = {
  playlists: [{title: '原歌单', tracks: [{id: 1, name: '保留'}]}],
  legacy: {keep: true},
};
const create = jest.fn<() => Promise<void>>(async () => {});
const remove = jest.fn<() => Promise<void>>(async () => {});
const toast = jest.fn();
jest.unstable_mockModule('../shared/rewind-ui/storage/playlistFiles', () => ({
  default: {getPlaylist: async () => document, create, remove},
}));
jest.unstable_mockModule('../shared/rewind-ui/components', () => ({ListItem: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/theme/constants', () => ({palette: {}}));
jest.unstable_mockModule('../playlists/rewind/CreatePlaylist', () => ({default: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('../shared/rewind-ui/locales/index', () => ({default: {}}));
jest.unstable_mockModule('react-native', () => ({
  Alert: undefined,
  FlatList: undefined,
  Pressable: undefined,
  Text: undefined,
  View: undefined,
  StyleSheet: {create: <T>(value: T) => value},
}));
const {default: Playlists} = await import('./Playlists');
test('创建歌单传递自定义封面，删除按歌单标识，创建失败保持页面状态', async () => {
  const page = new Playlists({
    apisOrder: ['custom'],
    accounts: [],
    navigation: {goBack() {}, navigate() {}},
    onRefresh: async () => {},
  });
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  await page.createPL({title: '新歌单', img: 'file:///cover.jpg'});
  expect(create).toHaveBeenCalledWith('新歌单', 'file:///cover.jpg');
  await page.deleteLocalPL('original');
  expect(remove).toHaveBeenCalledWith('original');
  const previous = page.state.custom;
  create.mockRejectedValue(new Error('无法写入'));
  await page.createPL({title: '不应出现', img: ''});
  expect(page.state.custom).toBe(previous);
  expect(toast).toHaveBeenCalledWith('创建歌单失败：无法写入');
  expect(document.playlists).toHaveLength(1);
});
