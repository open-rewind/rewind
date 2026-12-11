// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import {createFavoritesCursor, readAllFavoritesPage} from './AllFavorites';

const track = (sourceId: string, trackId: string): Track => ({
  ref: {sourceId, trackId},
  title: trackId,
  artists: ['歌手'],
});

test('全部喜爱每次每源仅读取一页，交错去重且隔离单源失败', async () => {
  const neteaseList = jest.fn(async ({offset}: {offset?: number}) =>
    offset === 0
      ? {tracks: [track('ne', '1'), track('ne', '2')], next: 2}
      : {tracks: [track('ne', '3')], next: undefined},
  );
  const qqList = jest
    .fn<({offset}: {offset?: number}) => Promise<{tracks: Track[]; next?: number}>>()
    .mockResolvedValueOnce({tracks: [track('qq', 'a')], next: 1})
    .mockRejectedValueOnce(new Error('操作频繁'));
  const sources = [
    {id: 'ne', name: '网易云音乐', favorites: {list: neteaseList}},
    {id: 'qq', name: 'QQ 音乐', favorites: {list: qqList}},
  ];
  const accounts = new Map([
    ['ne', {snapshot: () => ({loginProfile: {userId: 'u1'}})}],
    ['qq', {snapshot: () => ({loginProfile: {userId: 'u2'}})}],
  ]);
  const ctx = {
    musicLibrary: {snapshot: () => [{liked: true, track: track('ne', '1')}]},
    sources: {list: () => sources, get: (id: string) => sources.find((s) => s.id === id)},
    catalogAccounts: {get: (id: string) => accounts.get(id)},
  } as unknown as Context;
  const {initial, cursor} = createFavoritesCursor(ctx);
  expect(initial.map(({ref}) => ref.trackId)).toEqual(['1']);
  expect(cursor).toBeDefined();

  const signal = new AbortController().signal;
  const first = await readAllFavoritesPage(ctx, cursor!, signal);
  expect(neteaseList).toHaveBeenCalledTimes(1);
  expect(qqList).toHaveBeenCalledTimes(1);
  expect(first.tracks.map(({ref}) => ref.trackId)).toEqual(['a', '2']);
  expect(first.errors).toEqual([]);
  expect(first.next?.sources.map(({sourceId, offset}) => [sourceId, offset])).toEqual([
    ['ne', 2],
    ['qq', 1],
  ]);

  const second = await readAllFavoritesPage(ctx, first.next!, signal);
  expect(second.tracks.map(({ref}) => ref.trackId)).toEqual(['3']);
  expect(second.errors).toHaveLength(1);
  expect(second.errors[0]).toMatchObject({sourceId: 'qq', message: '操作频繁'});
  expect(second.next).toBeUndefined();
});
