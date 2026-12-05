import {jest} from '@jest/globals';
jest.unstable_mockModule('../../shared/catalog-ui/CollectionHeader', () => ({
  CollectionSurface: jest.fn(),
}));
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Track} from '@openrewind/music';
import {fromTrack, sourceIds} from '../../shared/catalog-ui/services/cordisTracks';
const saved: Track[] = [
  {ref: {sourceId: sourceIds.netEase, trackId: '1'}, title: '网易', artists: []},
  {ref: {sourceId: sourceIds.qqMusic, trackId: '1'}, title: 'QQ', artists: []},
  {ref: {sourceId: sourceIds.local, trackId: '1'}, title: '本地', artists: []},
];
const tracks = saved.map(fromTrack);
const document = {playlists: [{id: 'mixed', title: '混合', tracks: saved}]};
jest.unstable_mockModule('../../shared/rewind-ui/runtime', () => ({
  getContext: () => ({get: () => ({snapshot: () => document.playlists})}),
}));
const removeTracks = jest.fn<() => Promise<TrackFields[]>>().mockResolvedValue(tracks.slice(1));
jest.unstable_mockModule('../../shared/rewind-ui/storage/playlistFiles', () => ({
  default: {
    getPlaylist: async () => document,
    removeTracks,
  },
}));
jest.unstable_mockModule('../../shared/rewind-ui/native/toast', () => ({toast() {}}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Text', () => ({default: undefined}));
jest.unstable_mockModule('../../shared/rewind-ui/components/index', () => ({}));
jest.unstable_mockModule('../../shared/rewind-ui/features/tracks/SongRow', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../../shared/catalog-ui/playlists/PlaylistForeground', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Scrolling', () => ({}));
jest.unstable_mockModule('../../shared/rewind-ui/modals/index', () => ({}));
jest.unstable_mockModule('../../shared/rewind-ui/theme/constants', () => ({DEVICE_WIDTH: 400}));
jest.unstable_mockModule('../../shared/rewind-ui/locales/index', () => ({default: {}}));
jest.unstable_mockModule('../../shared/rewind-ui/utils/index', () => ({
  filterHelper: {
    quickSearch: (items: TrackFields[], query: string) =>
      items.filter((song) => song.name === query),
  },
}));
jest.unstable_mockModule('react-native', () => ({
  Animated: {Value: class {}},
  StyleSheet: {create: <T>(value: T) => value},
}));
const {default: CustomPlaylist} = await import('./CustomPlaylist');
test('筛选歌单后删除单曲只发送选中歌曲，保留搜索条件与未显示的歌曲', async () => {
  const page = new CustomPlaylist({
    route: {
      key: 'custom',
      name: 'CustomPlaylist',
      params: {id: 'mixed'},
    },
    navigation: {goBack() {}, navigate() {}},
  });
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  page.componentDidMount();
  page.searchSong('网易');
  expect(page.state.playlist).toEqual([tracks[0]]);
  await page.deleteItem(page.state.playlist[0]);
  expect(removeTracks).toHaveBeenCalledWith('mixed', [tracks[0]]);
  expect(page.state.playlist).toEqual([]);
  expect(page.state.oriList).toEqual([tracks[1], tracks[2]]);
});
