// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {QQMusicCatalog} from '@openrewind/music';
import {qqSavedCollections} from '../../../plugins/qqmusic/savedCollections';

const artists = jest.fn<QQMusicCatalog['user_subed_artist']>();
const albums = jest.fn<QQMusicCatalog['user_subed_album']>();
jest.unstable_mockModule('../shared/rewind-ui/components/MediaRow', () => ({default: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/components/Artwork', () => ({default: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/components/Text', () => ({default: undefined}));
jest.unstable_mockModule('./ArtworkShelf', () => ({
  default: undefined,
  ShelfHeading: undefined,
  ShelfTile: undefined,
}));
jest.unstable_mockModule('../shared/rewind-ui/events', () => ({emitter: {}}));
jest.unstable_mockModule(
  '../shared/rewind-ui/locales',
  () => import('../shared/rewind-ui/locales/zh_CN'),
);
jest.unstable_mockModule('react-native', () => ({
  ActivityIndicator: undefined,
  FlatList: undefined,
  Pressable: undefined,
  View: undefined,
  Dimensions: {get: () => ({width: 360, height: 800})},
  StatusBar: {currentHeight: 24},
  StyleSheet: {create: (styles: unknown) => styles},
}));
const {default: Subscriptions} = await import('./Subscriptions');

test('QQ 收藏按账号读取，续页沿平台的状态推进并保留详情标识', async () => {
  artists
    .mockResolvedValueOnce({
      items: [{mid: 'singer-a', name: '歌手 A', is_follow: 1}],
      hasMore: true,
    })
    .mockResolvedValueOnce({
      items: [{mid: 'singer-b', name: '歌手 B', is_follow: 1}],
      hasMore: false,
    });
  const client = {
    getSession: async () => ({
      musicKey: 'session',
      musicId: '123',
      cookies: 'session=test',
      token: 1,
      loginType: 2,
    }),
    user_subed_artist: artists,
    user_subed_album: albums,
  };
  const view = new Subscriptions({
    sourceId: 'org.openrewind.qqmusic',
    signedIn: true,
    read: qqSavedCollections(() => client),
    kind: 'artist',
    sourceName: 'QQ 音乐',
    query: '',
    onOpen() {},
    onAccount() {},
  });
  view.setState = (update) => {
    view.state = {
      ...view.state,
      ...(typeof update === 'function' ? update(view.state, view.props) : update),
    };
  };
  const request = new AbortController();
  await view.fetchPage(request);
  expect(view.state.hasMore).toBe(true);
  await view.fetchPage(request);
  expect(albums).not.toHaveBeenCalled();
  expect(artists.mock.calls).toEqual([[{offset: 0, limit: 30}], [{offset: 1, limit: 30}]]);
  expect(view.state.items.map(({page}) => page)).toEqual([
    {
      id: 'org.openrewind.qqmusic.ArtistPage',
      params: {api: 'qqMusic', item: {mid: 'singer-a', name: '歌手 A', is_follow: 1}},
    },
    {
      id: 'org.openrewind.qqmusic.ArtistPage',
      params: {api: 'qqMusic', item: {mid: 'singer-b', name: '歌手 B', is_follow: 1}},
    },
  ]);
  expect(view.state.hasMore).toBe(false);
});
