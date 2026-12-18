// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, jest, test} from '@jest/globals';
import {resolveAppleLink} from './links';

const {signal} = new AbortController();
const studio = {
  ref: {sourceId: 'org.openrewind.apple-music', trackId: '403037927'},
  title: 'Someone Like You',
  artists: ['Adele'],
};
const live = {...studio, ref: {...studio.ref, trackId: '6798551300'}};

test('专辑分享链接只使用 i 参数，按精确歌曲 ID 选择版本', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    url: 'https://music.apple.com/cn/song/someone-like-you/403037927',
  } as Response);
  const search = jest.fn(async () => ({tracks: [live, studio]}));
  const url = new URL('https://music.apple.com/cn/album/21/403037872?i=403037927&l=zh');
  expect(await resolveAppleLink(url, signal, search)).toBe(studio);
  expect(fetch).toHaveBeenCalledWith('https://music.apple.com/cn/song/403037927', {
    method: 'HEAD',
    credentials: 'omit',
    signal,
  });
  expect(search).toHaveBeenCalledWith('someone like you', {signal});
});

test('直接歌曲链接解码中文，找不到对应 ID 时不替换成相似录音', async () => {
  const search = jest.fn(async () => ({tracks: [live]}));
  const url = new URL('https://music.apple.com/cn/song/兰亭序/403037927');
  await expect(resolveAppleLink(url, signal, search)).rejects.toThrow('指定的版本');
  expect(search).toHaveBeenCalledWith('兰亭序', {signal});
});

test.each([
  'https://music.apple.com/cn/album/example/123',
  'https://music.apple.com/cn/playlist/example/123',
  'https://music.apple.com.example.org/cn/song/example/123',
  'https://music.apple.com/cn/album/example/123?i=-1',
])('忽略非歌曲地址 %s', async (link) => {
  const search = jest.fn(async () => ({tracks: []}));
  expect(await resolveAppleLink(new URL(link), signal, search)).toBeUndefined();
  expect(search).not.toHaveBeenCalled();
});
