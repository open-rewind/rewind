// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import {searchLrcLib} from './lrclib';

jest.unstable_mockModule('../shared/rewind-ui/native/info', () => ({versionName: 'test'}));
const song = {name: 'A & B', singer: '艺人', dt: 210000, path: 'content://audio/42'};
const record = {
  trackName: song.name,
  artistName: song.singer,
  duration: 210,
  instrumental: false,
  syncedLyrics: '[00:01]正文',
};

test('手动查询仅发送歌名和艺人，在匹配录音中优先采用最接近时长的同步歌词', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
    new Response(
      JSON.stringify([
        {...record, artistName: '其他歌手'},
        {...record, trackName: 'A & B (Live)'},
        {...record, duration: 211},
        {...record, syncedLyrics: null},
        {...record, syncedLyrics: '[00:01]匹配'},
      ]),
    ),
  );
  const result = await searchLrcLib(song, new AbortController().signal);
  expect(result).toMatchObject({sourceId: 'lrclib', lyric: [{txt: '匹配'}]});
  expect(fetch.mock.calls[0][0]).toBe(
    'https://lrclib.net/api/search?track_name=A%20%26%20B&artist_name=' +
      encodeURIComponent('艺人'),
  );
  expect(fetch.mock.calls[0][1]?.credentials).toBe('omit');
});

test('LRCLIB 区分无结果、请求失败和取消', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response(JSON.stringify([{...record, duration: 213}])))
    .mockResolvedValueOnce(new Response('', {status: 429}));
  const controller = new AbortController();
  expect((await searchLrcLib(song, controller.signal)).lyric).toEqual([]);
  await expect(searchLrcLib(song, controller.signal)).rejects.toThrow('429');
  controller.abort();
  await expect(searchLrcLib(song, controller.signal)).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(2);
});
