import {expect, jest, test} from '@jest/globals';
import type {HistoryEntry} from '@openrewind/music';

let entries: readonly HistoryEntry[] = [];
let listener: (() => void) | undefined;
const unsubscribe = jest.fn();
const remove = jest.fn(async () => {});
const toast = jest.fn();
jest.unstable_mockModule('../runtime', () => ({
  getContext: () => ({
    history: {
      snapshot: () => entries,
      subscribe: (callback: () => void) => {
        listener = callback;
        return unsubscribe;
      },
      remove,
    },
    sources: {get: (id: string) => ({name: id === 'third.party' ? 'Third Party' : id})},
  }),
}));
jest.unstable_mockModule('../components', () => ({PageContainer: undefined, Title: undefined}));
jest.unstable_mockModule('../features/library/HistorySelection', () => ({default: undefined}));
jest.unstable_mockModule('../features/tracks/SongRow', () => ({default: undefined}));
jest.unstable_mockModule('../components/Scrolling', () => ({LargeList: undefined}));
jest.unstable_mockModule('../native/toast', () => ({toast}));
jest.unstable_mockModule('../theme/constants', () => ({ITEM_HEIGHT: 70}));
jest.unstable_mockModule('../locales', () => ({default: {NETEASE_MUSIC: '网易云音乐'}}));
jest.unstable_mockModule('react-native', () => ({
  View: undefined,
  StyleSheet: {create: <T>(value: T) => value},
}));
const {default: History} = await import('./MusicHistory');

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
  page.onPickDelete([
    {api: 'third.party', id: 'one', sourceRef: {sourceId: 'third.party', trackId: 'opaque'}},
  ]);
  await Promise.resolve();
  expect(remove).toHaveBeenLastCalledWith([{sourceId: 'third.party', trackId: 'opaque'}]);
  expect(toast).not.toHaveBeenCalled();
});
