// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {Context} from '@openrewind/core';
import type {SourcePlaylists} from '@openrewind/music';

jest.unstable_mockModule('./qqmusic.png', () => ({default: 'qqmusic.png'}));
jest.unstable_mockModule('../../../src/host/shared/rewind-ui/locales', () => ({
  default: {QQ_MUSIC: 'QQ 音乐', SONG_COUNT: '首'},
}));
const {qqHome} = await import('./home');

test('QQ 资料库从音源歌单读取，保留目录号、封面、曲数和排序', async () => {
  const list = jest.fn<SourcePlaylists['list']>();
  const navigate = jest.fn();
  const ctx = {
    pluginId: 'qq',
    sources: {get: (id: string) => (id === 'qq' ? {playlists: {list}} : undefined)},
    rewindUi: {navigate},
  };
  const home = qqHome(ctx as unknown as Context);
  const signal = new AbortController().signal;
  const owned = {id: '1', title: '自建歌单', dirId: 12, artwork: 'cover', trackCount: 4};
  const saved = {id: '2', title: '收藏歌单', trackCount: 0};
  list.mockResolvedValue([owned, saved]);
  expect(await home.refresh({}, false, signal)).toBeUndefined();
  const result = await home.refresh(
    {loginProfile: {userId: '123'}, playlists: [{id: '2'}, {id: '1'}]},
    true,
    signal,
  );
  expect(list.mock.calls).toEqual([[{signal}]]);
  const items = result!.playlists!;
  expect(items.map(({id}) => id)).toEqual(['2', '1']);
  expect(home.displayPlaylist(items[0]).subtitle).toBe('0 首');
  expect(items.map((item) => home.displayPlaylist(item, {userId: '123'}).ownership)).toEqual([
    'saved',
    'owned',
  ]);
  home.openPlaylist(items[1], 1);
  expect(navigate).toHaveBeenCalledWith(
    'PlaylistPage',
    expect.objectContaining({
      sourceId: 'org.openrewind.qqmusic',
      id: '1',
      management: {
        id: 'org.openrewind.qqmusic.Playlist',
        params: expect.objectContaining({
          playlist: expect.objectContaining({id: '1', dirid: 12, picurl: 'cover', trackCount: 4}),
        }),
      },
    }),
  );
});
