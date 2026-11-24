import {beforeEach, expect, jest, test} from '@jest/globals';
import type {HistoryEntry} from '@openrewind/music';

let entries: readonly HistoryEntry[] = [];
let listener: (() => void) | undefined;
let serviceChanged: ((name: string) => void) | undefined;
let available = true;
const unsubscribe = jest.fn();
const stopWatching = jest.fn();
const remove = jest.fn(async () => {});
const toast = jest.fn();
const history = {
  snapshot: () => entries,
  subscribe: (callback: () => void) => {
    listener = callback;
    return unsubscribe;
  },
  remove,
};
jest.unstable_mockModule('../shared/rewind-ui/runtime', () => ({
  getContext: () => ({
    get: () => (available ? history : undefined),
    on: (_event: string, callback: (name: string) => void) => {
      serviceChanged = callback;
      return stopWatching;
    },
    sources: {get: (id: string) => ({name: id === 'third.party' ? 'Third Party' : id})},
  }),
}));
jest.unstable_mockModule('../shared/rewind-ui/components', () => ({
  PageContainer: undefined,
  Title: undefined,
}));
jest.unstable_mockModule('./history/HistorySelection', () => ({default: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/features/tracks/SongRow', () => ({
  default: undefined,
}));
jest.unstable_mockModule('../shared/rewind-ui/components/Scrolling', () => ({
  LargeList: undefined,
}));
jest.unstable_mockModule('../shared/rewind-ui/native/toast', () => ({toast}));
jest.unstable_mockModule('../shared/rewind-ui/theme/constants', () => ({ITEM_HEIGHT: 70}));
jest.unstable_mockModule('../shared/rewind-ui/locales', () => ({
  default: {NETEASE_MUSIC: '网易云音乐'},
}));
jest.unstable_mockModule('react-native', () => ({
  View: undefined,
  StyleSheet: {create: <T>(value: T) => value},
}));
const {default: History} = await import('./MusicHistory');
beforeEach(() => {
  jest.clearAllMocks();
  available = true;
});

function createPage() {
  const page = new History({navigation: {goBack() {}}});
  page.setState = (update, callback) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
    callback?.();
  };
  return page;
}

test('历史页面订阅服务的完整来源列表，离开页面只撤回订阅', () => {
  entries = [
    {
      playedAt: 2,
      track: {ref: {sourceId: 'third.party', trackId: 'one'}, title: 'Third', artists: ['Artist']},
    },
    {
      playedAt: 1,
      track: {
        ref: {sourceId: 'org.openrewind.netease', trackId: 'two'},
        title: 'Netease',
        artists: [],
      },
    },
  ];
  const page = createPage();
  page.componentDidMount();
  expect(page.sections).toEqual(['third.party', 'netEase']);
  expect(page.titles['third.party']).toBe('Third Party');
  expect(page.state.tracks['third.party'][0].sourceRef).toEqual(entries[0].track.ref);
  entries = entries.slice(1);
  listener?.();
  expect(page.sections).toEqual(['netEase']);
  page.componentWillUnmount();
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  expect(remove).not.toHaveBeenCalled();
});

test('删除历史传递稳定来源标识，不回写整个页面快照', async () => {
  const page = createPage();
  page.componentDidMount();
  page.onPickDelete([
    {api: 'third.party', id: 'one', sourceRef: {sourceId: 'third.party', trackId: 'opaque'}},
  ]);
  await Promise.resolve();
  expect(remove).toHaveBeenLastCalledWith([{sourceId: 'third.party', trackId: 'opaque'}]);
  expect(toast).not.toHaveBeenCalled();
  page.componentWillUnmount();
});

test('历史服务停用会撤回页面订阅和选择弹层，重新启用恢复内容', () => {
  const page = createPage();
  page.componentDidMount();
  page.state.showModal = true;
  available = false;
  serviceChanged?.('history');
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  expect(page.state).toMatchObject({tracks: {}, available: false, showModal: false});
  page.onPickDelete([{api: 'netEase', id: 1}]);
  expect(remove).not.toHaveBeenCalled();
  available = true;
  serviceChanged?.('history');
  expect(page.state.available).toBe(true);
  page.componentWillUnmount();
  expect(unsubscribe).toHaveBeenCalledTimes(2);
  expect(stopWatching).toHaveBeenCalledTimes(1);
});
