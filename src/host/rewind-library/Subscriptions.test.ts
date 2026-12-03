// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {QQMusicCatalog} from '@openrewind/music';
import {qqSavedCollections} from '../../../plugins/qqmusic/savedCollections';

const artists = jest.fn<QQMusicCatalog['user_subed_artist']>();
const albums = jest.fn<QQMusicCatalog['user_subed_album']>();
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
  const read = qqSavedCollections(() => client);
  const signal = new AbortController().signal;
  const first = await read('artist', {offset: 0, limit: 30, signal});
  if (first.signedOut || first.next == null) throw new Error('缺少下一页');
  const second = await read('artist', {offset: first.next, limit: 30, signal});
  if (second.signedOut) throw new Error('账号失效');
  expect(albums).not.toHaveBeenCalled();
  expect(artists.mock.calls).toEqual([[{offset: 0, limit: 30}], [{offset: 1, limit: 30}]]);
  expect([...first.items, ...second.items].map(({page}) => page)).toEqual([
    {
      id: 'org.openrewind.qqmusic.ArtistPage',
      params: {api: 'qqMusic', item: {mid: 'singer-a', name: '歌手 A', is_follow: 1}},
    },
    {
      id: 'org.openrewind.qqmusic.ArtistPage',
      params: {api: 'qqMusic', item: {mid: 'singer-b', name: '歌手 B', is_follow: 1}},
    },
  ]);
  expect(second.next).toBeUndefined();
});
