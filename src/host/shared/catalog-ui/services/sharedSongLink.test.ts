// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import {sharedSongId, sharedUrl} from './sharedSongLink';

const signal = new AbortController().signal;

test('解析分享文案、旧版链接与曲目详情地址', async () => {
  const netease = sharedUrl('分享歌曲（https://music.163.com/#/song?id=1342911169）');
  expect(await sharedSongId('netEase', netease!, signal)).toBe('1342911169');
  const qq = sharedUrl('蔡徐坤 - YOUNG (https://y.qq.com/n/yqq/song/004BxrBT3coQnC.html)');
  expect(await sharedSongId('qqMusic', qq!, signal)).toBe('004BxrBT3coQnC');
  expect(await sharedSongId('qqMusic', netease!, signal)).toBeUndefined();
  expect(sharedUrl('YOUNG')).toBeUndefined();
});

test.each([
  {
    api: 'netEase',
    text: '分享3Bangz的单曲《奥数题》: https://163cn.tv/bk5meLlN (来自@网易云音乐)',
    short: 'https://163cn.tv/bk5meLlN',
    location: 'https://music.163.com/song?id=1342911169',
    id: '1342911169',
  },
  {
    api: 'qqMusic',
    text: 'YOUNG https://c6.y.qq.com/base/fcgi-bin/u?__=z5anGLVTqurw @QQ音乐',
    short: 'https://c6.y.qq.com/base/fcgi-bin/u?__=z5anGLVTqurw',
    location: 'https://i.y.qq.com/v8/playsong.html?songmid=004BxrBT3coQnC',
    id: '004BxrBT3coQnC',
  },
] as const)('$api 分享短链使用 GET 跟随 302', async ({api, text, short, location, id}) => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    expect(input).toBe(short);
    const method = init?.method ?? 'GET';
    if (api === 'qqMusic' && method === 'HEAD') return new Response(null, {status: 500});
    expect(method).toBe('GET');
    expect(init?.redirect ?? 'follow').toBe('follow');
    const redirect = Response.redirect(location, 302);
    return {
      ok: true,
      status: 200,
      redirected: true,
      url: redirect.headers.get('location'),
    } as Response;
  });

  await expect(sharedSongId(api, sharedUrl(text)!, signal)).resolves.toBe(id);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('短链接沿平台跳转读取曲目标识，其他域名和资源不当成歌曲', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    url: 'https://y.qq.com/n/ryqq_v2/songDetail/004BxrBT3coQnC?ADTAG=h5_play_song',
  } as Response);
  const url = new URL('https://c6.y.qq.com/base/fcgi-bin/u?__=example&extra=1');
  await expect(sharedSongId('qqMusic', url, signal)).resolves.toBe('004BxrBT3coQnC');
  expect(fetch).toHaveBeenCalledWith('https://c6.y.qq.com/base/fcgi-bin/u?__=example', {
    credentials: 'omit',
    signal,
  });
  fetch.mockResolvedValueOnce({
    ok: true,
    url: 'https://music.163.com.example.org/song?id=1342911169',
  } as Response);
  await expect(
    sharedSongId('netEase', new URL('https://163cn.tv/example'), signal),
  ).rejects.toThrow('分享链接未指向可识别的歌曲');
});
