// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import {MusicLibrary} from './index';

test('资料库串行保存来源身份、入库和喜爱，失败保留上次快照', async () => {
  const persist = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const library = new MusicLibrary([], persist);
  const track = {ref: {sourceId: 'a', trackId: '1'}, title: '同名', artists: []};
  const other = {...track, ref: {...track.ref, sourceId: 'b'}};
  await Promise.all([
    library.setAdded(track, true),
    library.setLiked(track, true),
    library.setLiked(other, true),
  ]);
  expect(library.snapshot()).toHaveLength(2);
  const addedAt = library.entry(track.ref)?.addedAt;
  expect(typeof addedAt).toBe('number');
  await library.setAdded(track, true);
  expect(library.entry(track.ref)?.addedAt).toBe(addedAt);
  persist.mockRejectedValueOnce(new Error('写入失败'));
  await expect(library.setLiked(track, false)).rejects.toThrow('写入失败');
  expect(library.entry(track.ref)?.liked).toBe(true);
  await library.setAdded(track, false);
  expect(library.entry(track.ref)?.liked).toBe(true);
  await library.setLiked(track, false);
  expect(library.snapshot()).toEqual([{track: other, liked: true}]);
});
