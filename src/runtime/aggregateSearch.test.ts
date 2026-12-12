// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import type {MusicSource, Track} from '@openrewind/music';
import {AggregateSearch, rankSearchMatches} from '../host/search/results/AggregateSearch';
import {groupRecordings, preferredRecording} from '../host/search/results/recordings';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const track = (sourceId: string, trackId = '1'): Track => ({
  ref: {sourceId, trackId},
  title: trackId,
  artists: [],
});
function source(id: string, search: MusicSource['search']): MusicSource {
  return {id, name: id, search, resolve: async () => ({kind: 'test', payload: null})};
}
function deferred<T>() {
  let resolve!: (result: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return {promise, resolve};
}

test('聚合点播尊重手选引用，断网时优先设备文件和已下载版本', () => {
  const device = track('org.openrewind.local');
  const account = track('stream');
  const saved = track('saved');
  const offline = (t: Track) => t === saved;
  expect(preferredRecording([saved, device, account], account, offline, true)).toBe(account);
  expect(preferredRecording([account, saved, device], account, offline, false)).toBe(device);
  expect(preferredRecording([account, saved], device, offline, true)).toBe(saved);
  expect(preferredRecording([account, saved], saved, offline, false)).toBe(saved);
});

test('聚合搜索优先展示精确标题与歌手，并保留各来源的同名曲目', () => {
  const a = {...track('a'), title: 'YOUNG', artists: ['蔡徐坤']};
  const b = {...track('b'), title: 'Young', artists: ['另一位歌手']};
  const prefix = {...track('b', '2'), title: 'Young And Beautiful'};
  const groups = [
    {source: source('b', async () => ({tracks: [prefix, b]})), tracks: [prefix, b], loading: false},
    {source: source('a', async () => ({tracks: [a]})), tracks: [a], loading: false},
  ];
  expect(rankSearchMatches('ＹＯＵＮＧ', groups)).toEqual([b, a, prefix]);
  expect(rankSearchMatches('蔡徐坤 YOUNG', groups)).toEqual([a]);
  expect(rankSearchMatches('蔡徐坤', groups)).toEqual([a]);
});

test('同一录音展开后保留各平台标识，同名异版与不明确的匹配保持独立', () => {
  const a = {
    ...track('a'),
    title: '奥数题',
    artists: ['3Bangz'],
    album: '奥数题',
    durationMs: 139200,
  };
  const b = {...a, ref: {sourceId: 'b', trackId: 'qq-mid'}, durationMs: 140000};
  const live = {...b, ref: {sourceId: 'b', trackId: 'live'}, album: '现场专辑'};
  const cover = {...b, ref: {sourceId: 'b', trackId: 'cover'}, artists: ['翻唱者']};
  const unknown = {...b, ref: {sourceId: 'c', trackId: 'unknown'}, durationMs: undefined};
  const options = groupRecordings([a, b, live, cover, unknown]);
  expect([...options]).toEqual([
    [a, [a, b]],
    [b, [a, b]],
  ]);
  expect(groupRecordings([a, {...b, durationMs: 150000}]).size).toBe(0);
  expect(groupRecordings([a, b, {...a, ref: {sourceId: 'a', trackId: 'another'}}]).size).toBe(0);
});

test('一个音源失败不阻挡其他音源，按音源独立游标分页和重试', async () => {
  const search = new AggregateSearch();
  const failed = jest
    .fn<MusicSource['search']>()
    .mockRejectedValueOnce(new Error('离线'))
    .mockResolvedValue({tracks: [track('b')]});
  const paged = jest
    .fn<MusicSource['search']>()
    .mockResolvedValueOnce({tracks: [track('a')], cursor: 'next'})
    .mockResolvedValueOnce({tracks: [track('a'), track('a', '2')]});
  search.update('query', [source('a', paged), source('b', failed)]);
  await tick();
  expect(search.snapshot()[0].tracks).toEqual([track('a')]);
  expect(search.snapshot()[1].error).toEqual(new Error('离线'));
  search.load('a');
  search.load('b');
  await tick();
  expect(paged.mock.calls[1][1].cursor).toBe('next');
  expect(search.snapshot().map((group) => group.tracks.length)).toEqual([2, 1]);
  expect(search.snapshot().every((group) => !group.error && !group.cursor)).toBe(true);
  search.dispose();
});

test('改词与撤回音源取消请求，忽略不遵守 AbortSignal 的晚到结果', async () => {
  const search = new AggregateSearch();
  const old = deferred<{tracks: Track[]}>();
  const request = jest
    .fn<MusicSource['search']>()
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce({tracks: [track('a', 'new')]});
  const a = source('a', request);
  search.update('old', [a]);
  search.update('new', [a]);
  await tick();
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  old.resolve({tracks: [track('a', 'old')]});
  await tick();
  expect(search.snapshot()[0].tracks).toEqual([track('a', 'new')]);
  search.update('new', []);
  expect(search.snapshot()).toEqual([]);
  search.dispose();
});

test('增加音源保留已有结果，源重新注册后使用新实例', async () => {
  const search = new AggregateSearch();
  const request = jest.fn<MusicSource['search']>().mockResolvedValue({tracks: [track('a')]});
  const a = source('a', request);
  search.update('song', [a]);
  await tick();
  search.update('song', [a, source('b', async () => ({tracks: [track('b')]}))]);
  await tick();
  expect(request).toHaveBeenCalledTimes(1);
  expect(search.snapshot()).toHaveLength(2);
  search.update('song', [source('a', async () => ({tracks: [track('a', 'replacement')]}))]);
  await tick();
  expect(search.snapshot()[0].tracks[0].title).toBe('replacement');
  search.dispose();
});

test('并发上限为四，关闭页面后不继续启动排队查询', async () => {
  const search = new AggregateSearch();
  const pending = deferred<{tracks: Track[]}>();
  const request = jest.fn<MusicSource['search']>().mockReturnValue(pending.promise);
  search.update(
    'song',
    Array.from({length: 12}, (_, index) => source(String(index), request)),
  );
  expect(request).toHaveBeenCalledTimes(4);
  search.dispose();
  expect(request.mock.calls.every(([, options]) => options.signal.aborted)).toBe(true);
  pending.resolve({tracks: []});
  await tick();
  expect(request).toHaveBeenCalledTimes(4);
});
