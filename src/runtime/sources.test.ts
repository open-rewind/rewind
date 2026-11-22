// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import * as music from '../../plugins/music-services';

interface MediaRow {
  id: string;
  title: string;
  singer: string;
  album: string;
  duration: number;
}
const scan = jest.fn<() => Promise<{data: MediaRow[]}>>();
const getAudio = jest.fn<(id: string) => Promise<{uri: string; mimeType: string}>>();
const check = jest.fn<() => Promise<boolean>>();
const permission = jest.fn<() => Promise<string>>();
jest.unstable_mockModule('react-native', () => ({
  NativeModules: {RNMediaStore: {getPlayList: scan, getAudio}},
  PermissionsAndroid: {
    check,
    request: permission,
    PERMISSIONS: {READ_MEDIA_AUDIO: 'audio', READ_EXTERNAL_STORAGE: 'storage'},
    RESULTS: {GRANTED: 'granted'},
  },
  Platform: {Version: 36},
  ActivityIndicator: 'ActivityIndicator',
  Image: 'Image',
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View',
}));
const local = await import('../../plugins/local');
const netease = await import('../../plugins/netease');
const qqmusic = await import('../../plugins/qqmusic');
const contexts: Context[] = [];

beforeEach(() => {
  scan.mockReset();
  getAudio
    .mockReset()
    .mockResolvedValue({uri: 'content://media/external/audio/media/42', mimeType: 'audio/mpeg'});
  check.mockReset().mockResolvedValue(true);
  permission.mockReset().mockResolvedValue('denied');
});
afterEach(async () => {
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose();
});

async function runtime() {
  const ctx = new Context();
  contexts.push(ctx);
  const values = new Map<string, unknown>();
  ctx.provide('storage', {
    async get<T>(key: string, fallback: T) {
      return values.has(key) ? (values.get(key) as T) : fallback;
    },
    async set(key: string, value: unknown) {
      values.set(key, value);
    },
    async delete(key: string) {
      values.delete(key);
    },
  });
  await ctx.use(music).await();
  return ctx;
}
const signal = () => new AbortController().signal;
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status});
const qq = (data: unknown) => response({code: 0, req_0: {code: 0, data}});

test('本地音源直接查询媒体库，以记录 ID 生成播放资源并明确拒绝缺失权限', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  scan.mockResolvedValue({
    data: [
      {id: '42', title: '晨光', singer: '歌手', album: '专辑', duration: 120000},
      {id: '43', title: '夜色', singer: '', album: '', duration: 250000},
    ],
  });
  const source = ctx.sources.get(local.manifest.id)!;
  expect(await source.search('歌手', {signal: signal()})).toEqual({
    tracks: [
      {
        ref: {sourceId: local.manifest.id, trackId: '42'},
        title: '晨光',
        artists: ['歌手'],
        album: '专辑',
        durationMs: 120000,
      },
    ],
  });
  expect(await source.resolve('42', {signal: signal()})).toEqual({
    kind: 'media.uri',
    payload: {uri: 'content://media/external/audio/media/42'},
  });
  check.mockResolvedValue(false);
  await expect(source.search('', {signal: signal()})).rejects.toThrow('未获得读取本地音乐权限');
  expect(scan).toHaveBeenCalledTimes(1);
});

test('本地解析只查询指定记录，MP3 与 MIDI 路由到不同后端资源', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  getAudio.mockImplementation(async (id) => {
    if (id === '42')
      return {uri: 'content://media/external/audio/media/42', mimeType: 'audio/mpeg'};
    if (id === '43')
      return {uri: 'content://media/external/audio/media/43', mimeType: 'audio/midi'};
    throw new Error('本地音乐已不存在');
  });
  const source = ctx.sources.get(local.manifest.id)!;
  expect(await source.resolve('42', {signal: signal()})).toEqual({
    kind: 'media.uri',
    payload: {uri: 'content://media/external/audio/media/42'},
  });
  expect(await source.resolve('43', {signal: signal()})).toEqual({
    kind: 'media.midi',
    payload: {uri: 'content://media/external/audio/media/43'},
  });
  await expect(source.resolve('404', {signal: signal()})).rejects.toThrow('本地音乐已不存在');
  await expect(source.resolve('../42', {signal: signal()})).rejects.toThrow('本地曲目标识无效');
  expect(getAudio.mock.calls.map(([id]) => id)).toEqual(['42', '43', '404']);
  expect(scan).not.toHaveBeenCalled();
});

test('网易源没有 UI 依赖，空查询不联网，分页与平台错误保持原义', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const ctx = await runtime();
  await ctx.use(netease, {highQuality: false}).await();
  const source = ctx.sources.get(netease.manifest.id)!;
  expect(await source.search('', {signal: signal()})).toEqual({tracks: []});
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(
    response({
      code: 200,
      result: {
        songCount: 31,
        songs: [
          {id: 123, name: '歌曲', artists: [{name: '歌手'}], album: {name: ''}, duration: 200000},
        ],
      },
    }),
  );
  const page = await source.search('关键词', {signal: signal(), cursor: '29'});
  expect(page.cursor).toBe('30');
  expect(page.tracks[0].ref).toEqual({sourceId: netease.manifest.id, trackId: '123'});
  expect(String(fetch.mock.calls[0][0])).toContain('offset=29');
  expect(fetch.mock.calls[0][1]?.credentials).toBe('omit');
  fetch.mockResolvedValueOnce(response({code: 301, message: '请登录'}));
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('301 · 请登录');
  fetch.mockResolvedValueOnce(response({}, 503));
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('HTTP 503');
});

test('网易播放解析携带会话和配置音质，拒绝试听并每次重新获取资源', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const ctx = await runtime();
  await ctx.use(netease, {highQuality: true}).await();
  const source = ctx.sources.get(netease.manifest.id)!;
  fetch.mockResolvedValueOnce(
    response({
      code: 200,
      data: [{id: 123, code: 200, url: 'https://audio.example/first', freeTrialInfo: {start: 0}}],
    }),
  );
  await expect(source.resolve('123', {signal: signal()})).rejects.toThrow('仅提供试听');
  fetch.mockResolvedValueOnce(
    response({
      code: 200,
      data: [{id: 123, code: 200, url: 'http://audio.example/second', freeTrialInfo: null}],
    }),
  );
  expect(await source.resolve('123', {signal: signal()})).toEqual({
    kind: 'media.uri',
    payload: {uri: 'https://audio.example/second'},
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(String(fetch.mock.calls[1][0])).toContain('br=320000');
  expect(fetch.mock.calls[1][1]?.credentials).toBe('include');
});

test('QQ 搜索沿用服务器会话和游标，缺失曲目不是空结果', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const ctx = await runtime();
  await ctx.use(qqmusic, {highQuality: false}).await();
  const source = ctx.sources.get(qqmusic.manifest.id)!;
  fetch.mockResolvedValueOnce(
    qq({
      meta: {sid: 'search-session', nextpage: 7, nextpage_start: {song: 31}, ret: 0},
      body: {
        item_song: {
          items: [
            {
              mid: 'track-mid',
              name: '歌曲',
              singer: [{name: ''}],
              album: {name: ''},
              interval: 123,
            },
          ],
        },
      },
    }),
  );
  const first = await source.search('关键词', {signal: signal()});
  expect(first.tracks[0].durationMs).toBe(123000);
  fetch.mockResolvedValueOnce(
    qq({meta: {sid: 'search-session', nextpage: -1, nextpage_start: {song: -1}, ret: 0}, body: {}}),
  );
  expect(await source.search('关键词', {signal: signal(), cursor: first.cursor})).toEqual({
    tracks: [],
    cursor: undefined,
  });
  const query = new URL(String(fetch.mock.calls[1][0])).searchParams.get('data')!;
  expect(JSON.parse(query).req_0.param).toMatchObject({
    searchid: 'search-session',
    page_id: 7,
    page_start: {song: 31},
  });
  expect(fetch.mock.calls[1][1]?.credentials).toBe('omit');
  fetch.mockResolvedValueOnce(
    qq({meta: {sid: 'search-session', nextpage: 8, nextpage_start: {song: 50}, ret: 0}, body: {}}),
  );
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('响应缺少曲目');
});

test('停用音源取消正在执行的 fetch，旧引用不能再发起请求', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  let requestSignal: RequestInit['signal'];
  fetch.mockImplementation(
    (_url, options) =>
      new Promise((_resolve, reject) => {
        requestSignal = options?.signal ?? undefined;
        requestSignal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      }),
  );
  const ctx = await runtime();
  const fiber = ctx.use(netease, {highQuality: false});
  await fiber.await();
  const source = ctx.sources.get(netease.manifest.id)!;
  const pending = expect(source.search('关键词', {signal: signal()})).rejects.toThrow('aborted');
  await fiber.dispose();
  await pending;
  expect(requestSignal?.aborted).toBe(true);
  expect(ctx.sources.get(netease.manifest.id)).toBeUndefined();
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('音源已停用');
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('不可中断的媒体扫描完成后，也不能交付已停用音源的结果', async () => {
  let complete!: (value: {data: MediaRow[]}) => void;
  let began!: () => void;
  const entered = new Promise<void>((resolve) => {
    began = resolve;
  });
  scan.mockImplementation(() => {
    began();
    return new Promise((resolve) => {
      complete = resolve;
    });
  });
  const ctx = await runtime();
  const fiber = ctx.use(local);
  await fiber.await();
  const source = ctx.sources.get(local.manifest.id)!;
  const pending = expect(source.search('', {signal: signal()})).rejects.toMatchObject({
    name: 'AbortError',
  });
  await entered;
  await fiber.dispose();
  complete({data: [{id: '42', title: '歌曲', singer: '歌手', album: '', duration: 123000}]});
  await pending;
});
