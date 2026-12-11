import {jest} from '@jest/globals';
const dislike = jest.fn<() => Promise<unknown>>();
const songs = jest.fn<() => Promise<unknown>>();
const playlists = jest.fn<() => Promise<unknown>>();
const toast = jest.fn();
jest.unstable_mockModule('../../../src/host/shared/catalog-ui/services/index', () => ({
  Netease: {recommend_dislike: dislike, recommend_songs: songs, recommend_playlists: playlists},
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/components/index', () => ({}));
jest.unstable_mockModule(
  '../../../src/host/shared/rewind-ui/components/TrackListPlaceholder',
  () => ({
    default: undefined,
  }),
);
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/features/tracks/SongRow', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/components/EmptyState', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/components/MediaRow', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/components/Scrolling', () => ({}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/native/TabbedViewPager', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/locales/index', () => ({
  default: {ERROR: '失败'},
}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/utils/index', () => ({}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/events/index', () => ({}));
jest.unstable_mockModule('react-native', () => ({}));
const {default: Recommend} = await import('./MusicRecommend');
const {createDiscovery} = await import('../catalog/discovery');
beforeEach(() => {
  dislike.mockReset();
  songs.mockReset();
  playlists.mockReset();
  toast.mockReset();
});
test('推荐歌曲失败时仍可读取推荐歌单并结束加载', async () => {
  const page = new Recommend({
    navigation: {navigate() {}, goBack() {}},
    route: {key: 'recommend', name: 'MusicRecommend'},
  });
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  songs.mockRejectedValue(new Error('推荐歌曲暂不可用'));
  playlists.mockResolvedValue({code: 200, recommend: [{id: 1, name: '推荐歌单'}]});
  await page.getRe();
  expect(page.state.playlistData).toEqual([{id: 1, name: '推荐歌单'}]);
  expect(page.state.loaded).toBe(true);
  expect(page.state.songError).toBe('推荐歌曲暂不可用');
  expect(toast).toHaveBeenCalledWith('推荐歌曲暂不可用');
});
test('服务端返回 200 且 data 为 null 时归一化为空推荐，缺失 data 或非 200 仍暴露错误', async () => {
  const cryptoRequest = jest.fn<() => Promise<unknown>>();
  const discovery = createDiscovery({
    getCsrfToken: async () => 'token',
    cryptoRequest,
  } as unknown as Parameters<typeof createDiscovery>[0]);
  cryptoRequest.mockResolvedValueOnce({code: 200, data: null});
  await expect(discovery.recommend_songs()).resolves.toEqual({
    code: 200,
    data: null,
    recommend: [],
  });
  cryptoRequest.mockResolvedValueOnce({code: 200});
  await expect(discovery.recommend_songs()).resolves.toEqual({code: 200, recommend: undefined});
  cryptoRequest.mockResolvedValueOnce({code: 400, data: null});
  await expect(discovery.recommend_songs()).resolves.toEqual({
    code: 400,
    data: null,
    recommend: undefined,
  });
  const page = new Recommend({
    navigation: {navigate() {}, goBack() {}},
    route: {key: 'recommend', name: 'MusicRecommend'},
  });
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  songs.mockResolvedValue({code: 200, recommend: []});
  playlists.mockResolvedValue({code: 200, recommend: []});
  await page.getRe();
  expect(page.state.data).toEqual([]);
  expect(page.state.songError).toBe('');
  expect(page.state.playlistError).toBe('');
  expect(page.state.loaded).toBe(true);
  expect(toast).not.toHaveBeenCalled();
});
test('不感兴趣请求失败保留原歌曲，成功后才替换，卸载使迟到响应失效', async () => {
  const page = new Recommend({
    navigation: {navigate() {}, goBack() {}},
    route: {key: 'recommend', name: 'MusicRecommend'},
  });
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  const song = {id: 1, name: '原歌曲'};
  page.state = {...page.state, data: [song]};
  dislike.mockRejectedValue(new Error('请求被拒绝'));
  await page.onDisklikeSong(song, 0);
  expect(page.state.data).toEqual([song]);
  expect(toast).toHaveBeenCalledWith('请求被拒绝');
  dislike.mockResolvedValue({code: 200, data: {id: 2, name: '替换'}});
  await page.onDisklikeSong(song, 0);
  expect(page.state.data).toEqual([{id: 2, name: '替换'}]);
  const current = page.state.data[0];
  let resolve!: (value: unknown) => void;
  dislike.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const pending = page.onDisklikeSong(current, 0);
  page.componentWillUnmount();
  resolve({code: 200, data: {id: 3, name: '迟到'}});
  await pending;
  expect(page.state.data).toEqual([current]);
});
