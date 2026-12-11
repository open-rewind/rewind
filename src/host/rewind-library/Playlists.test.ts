import {jest} from '@jest/globals';
import * as z from 'zod/mini';
import type {MusicAccountState, MusicSource, SourcePlaylist} from '@openrewind/music';
const document = {
  playlists: [{title: '原歌单', tracks: [{id: 1, name: '保留'}]}],
  legacy: {keep: true},
};
const create = jest.fn<(title: string, artwork?: string) => Promise<{id: string; title: string}>>(
  async (title) => ({id: 'new', title}),
);
const local = {id: 'org.openrewind.local', name: '本地音乐'};
const list = jest.fn<(options: {signal: AbortSignal}) => Promise<readonly SourcePlaylist[]>>();
const community: MusicSource = {
  id: 'community',
  name: '社区音源',
  playlists: {list, tracks: async () => []},
  search: async () => ({tracks: []}),
  resolve: async () => {
    throw new Error('未使用');
  },
};
jest.unstable_mockModule('../shared/rewind-ui/runtime', () => ({
  getContext: () => ({
    sources: {
      list: () => [local, community],
      get: (id: string) => (id === community.id ? community : local),
    },
    get: () => ({create}),
  }),
}));
const remove = jest.fn<() => Promise<void>>(async () => {});
const toast = jest.fn();
jest.unstable_mockModule('../shared/rewind-ui/storage/playlistFiles', () => ({
  default: {getPlaylist: async () => document, create, remove},
}));
jest.unstable_mockModule('../shared/rewind-ui/components/Icon', () => ({default: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/components/EmptyState', () => ({default: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/components/MediaRow', () => ({default: undefined}));
jest.unstable_mockModule('./LibraryGridTile', () => ({default: undefined}));
jest.unstable_mockModule('./SourceFilterBar', () => ({default: undefined}));
jest.unstable_mockModule('../shared/catalog-ui/SourceMark', () => ({default: undefined}));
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
  useColorScheme: () => 'light',
  StyleSheet: {create: <T>(value: T) => value},
}));
const {default: Playlists} = await import('./Playlists');
test('创建歌单传递自定义封面，删除按歌单标识，创建失败保持页面状态', async () => {
  const page = new Playlists({
    apisOrder: ['custom'],
    errors: new Map(),
    onError() {},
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
  await page.createPL(local.id, '新歌单', 'file:///cover.jpg');
  expect(create).toHaveBeenCalledWith('新歌单', 'file:///cover.jpg');
  await page.deleteLocalPL('original');
  expect(remove).toHaveBeenCalledWith('original');
  const previous = page.state.custom;
  create.mockRejectedValue(new Error('无法写入'));
  await expect(page.createPL(local.id, '不应出现')).rejects.toThrow('无法写入');
  expect(page.state.custom).toBe(previous);
  expect(document.playlists).toHaveLength(1);
});

test('社区歌单等待登录，换账号时丢弃旧请求，退出时清空私有歌单', async () => {
  let state: MusicAccountState = {};
  let notify!: () => void;
  const page = new Playlists({
    apisOrder: [],
    errors: new Map(),
    onError() {},
    navigation: {goBack() {}, navigate() {}},
    onRefresh: async () => {},
    accounts: [
      {
        id: community.id,
        page: 'community/login',
        snapshot: () => state,
        subscribe(listener) {
          notify = listener;
          return () => {};
        },
      },
    ],
  });
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  const loads = jest.spyOn(page, 'loadSourcePlaylists');
  page.watchAccounts();
  await page.loadSourcePlaylists();
  expect(list).not.toHaveBeenCalled();
  let finish!: (items: readonly SourcePlaylist[]) => void;
  list.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  state = {loginProfile: {userId: 'A'}};
  notify();
  const previous = loads.mock.results.at(-1)!.value;
  list.mockResolvedValueOnce([{id: 'new', title: 'B 的歌单'}]);
  state = {loginProfile: {userId: 'B'}};
  notify();
  await loads.mock.results.at(-1)!.value;
  expect(list.mock.calls[0][0].signal.aborted).toBe(true);
  finish([{id: 'old', title: 'A 的歌单'}]);
  await previous;
  expect(page.rows(community.id).map((row) => row.title)).toEqual(['B 的歌单']);
  state = {};
  notify();
  await loads.mock.results.at(-1)!.value;
  expect(page.rows(community.id)).toEqual([]);
  expect(page.state.remote.has(community)).toBe(false);
  expect(list).toHaveBeenCalledTimes(2);
  page.componentWillUnmount();
});

test('后台歌单响应格式异常只反馈给出错音源', async () => {
  const onError = jest.fn();
  const page = new Playlists({
    apisOrder: [],
    errors: new Map(),
    onError,
    accounts: [],
    navigation: {goBack() {}, navigate() {}},
    onRefresh: async () => {},
  });
  page.setState = () => {};
  list.mockImplementationOnce(async () =>
    z.parse(z.array(z.object({id: z.string(), title: z.string()})), {}),
  );
  await page.loadSourcePlaylists();
  expect(onError).toHaveBeenLastCalledWith(community.id, '音源返回的数据格式异常');
  expect(toast).not.toHaveBeenCalled();
});
