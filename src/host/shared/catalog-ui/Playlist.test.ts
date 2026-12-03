import {jest} from '@jest/globals';
import {emitter} from '../rewind-ui/events';
import type {SourcePlaylists} from '@openrewind/music';
jest.unstable_mockModule('./CollectionHeader', () => ({CollectionSurface: jest.fn()}));
import type Actions from './playlists/actions';
const heart = jest.fn<typeof Actions.onHeartMode>();
const subscribe = jest.fn<typeof Actions.onSubscribe>();
const toast = jest.fn();
const offerPage = jest.fn(async (..._args: unknown[]) => false);
jest.unstable_mockModule('./platformPage', () => ({offerPlatformPage: offerPage}));
const loadCached = jest.fn<() => Promise<{id: number; name: string; tracks: {id: number}[]}[]>>();
const loadPlaylist = jest.fn<typeof Actions.getFromNetease>();
const remove = jest.fn<NonNullable<SourcePlaylists['remove']>>();
jest.unstable_mockModule('./playlists/actions', () => ({
  default: {onHeartMode: heart, onSubscribe: subscribe, getFromNetease: loadPlaylist},
}));
jest.unstable_mockModule('../rewind-ui/player/commands', () => ({
  subscribePlaybackEvent: () => ({remove() {}}),
}));
jest.unstable_mockModule('../rewind-ui/components/index', () => ({}));
jest.unstable_mockModule('../rewind-ui/components/Scrolling', () => ({}));
jest.unstable_mockModule('../rewind-ui/features/tracks/SwipeTrackRow', () => ({
  SwipeTrackRow: undefined,
}));
jest.unstable_mockModule('./playlists/PlaylistForeground', () => ({
  default: undefined,
}));
jest.unstable_mockModule('./playlists/PlaylistTabs', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../rewind-ui/modals/index', () => ({}));
jest.unstable_mockModule('../rewind-ui/utils/index', () => ({}));
jest.unstable_mockModule('../rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('../rewind-ui/runtime', () => ({
  getContext: () => ({
    get: () => undefined,
    sources: {
      get: (id: string) =>
        id === 'org.openrewind.netease' ? {playlists: {remove}} : {playlists: {}},
    },
  }),
}));
jest.unstable_mockModule('../rewind-ui/storage/lastSong', () => ({
  default: {get: async () => null},
}));
jest.unstable_mockModule('./storage/users', () => ({
  default: {getNeteasePlaylistCache: loadCached},
}));
jest.unstable_mockModule('../rewind-ui/components/Text', () => ({default: undefined}));
jest.unstable_mockModule('@react-native-clipboard/clipboard', () => ({default: {}}));
jest.unstable_mockModule('../rewind-ui/theme/constants', () => ({
  DEVICE_WIDTH: 400,
  ITEM_HEIGHT: 70,
}));
jest.unstable_mockModule('../rewind-ui/locales/index', () => ({default: {}}));
jest.unstable_mockModule('react-native', () => ({
  Animated: {Value: class {}},
  StyleSheet: {create: <T>(value: T) => value},
}));
const {default: Playlist} = await import('./Playlist');
function createPage() {
  const page = new Playlist({
    route: {key: 'playlist', name: 'Playlist', params: {api: 'netEase', playlist: {id: 42}}},
    navigation: {goBack() {}, navigate() {}},
  });
  page.active = true;
  page.state = {...page.state, playlist: [{id: 1}], playlistId: 42};
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  return page;
}
beforeEach(() => {
  heart.mockReset();
  subscribe.mockReset();
  toast.mockClear();
  remove.mockReset();
});

test('歌单删除绑定来源和歌单，完整写入后才通知对应列表刷新', async () => {
  const page = createPage();
  expect(page.playlistRemoval()).toBeUndefined();
  page.state = {...page.state, isCreatedByMe: true, api: 'qqMusic'};
  expect(page.playlistRemoval()).toBeUndefined();
  page.state = {...page.state, api: 'netEase'};
  const owned = page.playlistRemoval()!;
  page.state = {...page.state, playlistId: 43};
  await expect(owned([{id: 101}])).rejects.toThrow('歌单已变更');
  expect(remove).not.toHaveBeenCalled();
  page.state = {...page.state, playlistId: 42};
  const changed = jest.fn();
  const sub = emitter.addListener('SourcePlaylistChanged', changed);
  try {
    remove.mockRejectedValueOnce(new Error('无权编辑')).mockResolvedValueOnce(undefined);
    await expect(owned([{id: 101}])).rejects.toThrow('无权编辑');
    expect(changed).not.toHaveBeenCalled();
    await owned([{id: 101}, {id: 102}]);
    expect(remove).toHaveBeenLastCalledWith(
      '42',
      ['101', '102'].map((trackId) => ({sourceId: 'org.openrewind.netease', trackId})),
      {signal: expect.anything()},
    );
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith({sourceId: 'org.openrewind.netease', playlistId: '42'});
  } finally {
    sub.remove();
  }
});

test('歌单缓存保留已知歌曲数，网络新内容不被迟到缓存覆盖', async () => {
  const page = createPage();
  page.state = {...page.state, trackCount: 800};
  loadCached.mockResolvedValueOnce([{id: 42, name: '缓存', tracks: [{id: 1}]}]);
  page.netEaseStorageList(42);
  await Promise.resolve();
  expect(page.state.trackCount).toBe(800);
  let finish!: (value: {id: number; name: string; tracks: {id: number}[]}[]) => void;
  loadCached.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  page.netEaseStorageList(42);
  loadPlaylist.mockResolvedValueOnce({
    id: 42,
    name: '网络',
    tracks: [{id: 2}],
    trackCount: 801,
    subscribed: true,
    moreFunc: undefined,
  });
  await page.switchNetease({api: 'netEase', playlist: {id: 42}});
  finish([{id: 42, name: '迟到缓存', tracks: [{id: 1}]}]);
  await Promise.resolve();
  expect(page.state).toMatchObject({name: '网络', trackCount: 801, playlist: [{id: 2}]});
});

test('刷新失败保留原列表和错误，首次失败结束加载', async () => {
  const page = createPage();
  loadPlaylist.mockRejectedValue(new Error('网络不可用'));
  await page.switchNetease({api: 'netEase', playlist: {id: 42}});
  expect(page.state).toMatchObject({playlist: [{id: 1}], loading: false, loadError: '网络不可用'});
  page.state = {...page.state, playlist: []};
  await page.switchNetease({api: 'netEase', playlist: {id: 42}});
  expect(page.state.loading).toBe(false);
});
test('心动等待时显示状态且重复点击共用一次请求，离开页面使结果失效', async () => {
  const page = createPage();
  let finish!: () => void;
  heart.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const pending = page.onHeartMode();
  await page.onHeartMode();
  expect(page.state.heartPending).toBe(true);
  expect(heart).toHaveBeenCalledTimes(1);
  const isCurrent = heart.mock.calls[0][1]!;
  expect(isCurrent()).toBe(true);
  page.active = false;
  expect(isCurrent()).toBe(false);
  finish();
  await pending;
});
test('收藏等待结束后恢复按钮，失败保留原收藏状态和原因', async () => {
  const page = createPage();
  let reject!: (error: Error) => void;
  subscribe.mockImplementation(
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  const pending = page.onSubscribe(42);
  await page.onSubscribe(42);
  expect(subscribe).toHaveBeenCalledTimes(1);
  expect(page.state.subscribePending).toBe(true);
  const previous = page.state.subscribed;
  reject(new Error('收藏被拒绝'));
  await pending;
  expect(page.state.subscribePending).toBe(false);
  expect(page.state.subscribed).toBe(previous);
  expect(offerPage).toHaveBeenCalledWith(
    'netEase',
    'playlist',
    '42',
    expect.objectContaining({message: '收藏被拒绝'}),
    expect.anything(),
  );
});
