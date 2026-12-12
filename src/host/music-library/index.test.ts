// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import {MusicLibrary, SourcePreferences} from './index';
import {LibraryCollections, type LibraryCollection} from './collections';

test('录音偏好优先最近手选的完整引用，失败写入不改变偏好', async () => {
  const a = {ref: {sourceId: 'a', trackId: '1'}, title: 'A', artists: []};
  const b = {...a, ref: {sourceId: 'b', trackId: '1'}};
  const persist = jest
    .fn<(keys: readonly string[]) => Promise<void>>()
    .mockResolvedValue(undefined);
  const choices = new SourcePreferences([], persist);
  await Promise.all([choices.remember(a), choices.remember(b)]);
  expect(choices.preferred([a, b])).toBe(b);
  expect(choices.preferred([a])).toBe(a);
  persist.mockRejectedValueOnce(new Error('只读'));
  await expect(choices.remember(a)).rejects.toThrow('只读');
  expect(choices.preferred([a, b])).toBe(b);
  expect(new SourcePreferences(persist.mock.calls[1][0], persist).preferred([a, b])).toBe(b);
});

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

test('收藏与批量入库各写一次，重启后可独立移除收藏或下载', async () => {
  const persist = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const library = new MusicLibrary([], persist);
  const one = {ref: {sourceId: 'a', trackId: '1'}, title: '歌曲一', artists: []};
  const two = {...one, ref: {...one.ref, trackId: '2'}};
  await library.setLiked(one, true);
  expect(library.entry(one.ref)).toEqual({track: one, liked: true});
  await library.setAdded([one, two, two], true);
  expect(persist).toHaveBeenCalledTimes(2);
  await library.setOfflineFile(one, 'audio-1-1');
  const restarted = new MusicLibrary(library.snapshot(), persist);
  await restarted.setAdded(one, false);
  expect(restarted.entry(one.ref)).toMatchObject({liked: true, offlineFile: 'audio-1-1'});
  await restarted.setLiked(one, false);
  expect(restarted.entry(one.ref)?.offlineFile).toBe('audio-1-1');
  await restarted.setOfflineFile(one);
  expect(restarted.entry(one.ref)).toBeUndefined();
  await restarted.close();
  await expect(restarted.setAdded(one, true)).rejects.toThrow('资料库已关闭');
});

test('收藏按来源和类型保留，失败写入后重新加载已保存的集合', async () => {
  let stored: readonly LibraryCollection[] = [];
  const persist = jest.fn(async (next: readonly LibraryCollection[]) => {
    stored = next;
  });
  const library = new LibraryCollections(stored, persist);
  const album = {kind: 'album', sourceId: 'a', id: '1', title: '同名'} as const;
  const otherAlbum = {...album, sourceId: 'b'};
  const artist = {...album, kind: 'artist'} as const;
  await Promise.all([
    library.set(album, true),
    library.set(otherAlbum, true),
    library.set(artist, true),
  ]);
  persist.mockRejectedValueOnce(new Error('写入失败'));
  await expect(library.set(album, false)).rejects.toThrow('写入失败');
  await library.close();
  const restarted = new LibraryCollections(stored, persist);
  expect(restarted.snapshot()).toEqual([artist, otherAlbum, album]);
  await restarted.set(artist, false);
  expect(restarted.has('album', album)).toBe(true);
  expect(restarted.has('artist', artist)).toBe(false);
});
