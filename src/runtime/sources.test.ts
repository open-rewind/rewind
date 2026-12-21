// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {afterEach, beforeEach, expect, jest, test} from '@jest/globals';
import {Context} from '@openrewind/core';
import * as music from '../host/music-services';
import {officialCatalog} from '../host/shared/catalog-ui/services/officialCatalog';

interface MediaRow {
  id: string;
  title: string;
  singer: string;
  album: string;
  duration: number;
}
const scan = jest.fn<() => Promise<{data: MediaRow[]}>>();
const searchMedia = jest.fn<(query: string, afterId: string) => Promise<{data: MediaRow[]}>>();
const entityTracks = jest.fn<(kind: string, id: string) => Promise<{data: MediaRow[]}>>();
const recent = jest.fn<() => Promise<{data: MediaRow[]}>>();
const getAudio = jest.fn<(id: string) => Promise<{uri: string; mimeType: string}>>();
const getArtWork = jest.fn<(id: string) => Promise<string>>();
const getLyrics = jest.fn<(id: string) => Promise<{text: string; embedded: boolean} | null>>();
const deleteAudio = jest.fn<(id: string) => Promise<boolean>>();
const check = jest.fn<() => Promise<boolean>>();
const permission = jest.fn<() => Promise<string>>();
const cookieGet = jest.fn<() => Promise<Record<string, {name: string; value: string}>>>();
const cookieClear = jest.fn<(url: string) => Promise<true>>();
const weapi = jest.fn<(data: string) => Promise<{params: string; encSecKey: string}>>();
const eapi = jest.fn<(path: string, data: string) => Promise<string>>();
type HttpOptions = {signal: AbortSignal; headers: Record<string, string>};
const httpGet = jest.fn<(url: string, options: HttpOptions) => Promise<{data: unknown}>>();
const httpPost =
  jest.fn<(url: string, body: string, options: HttpOptions) => Promise<{data: unknown}>>();
jest.unstable_mockModule('axios', () => ({
  default: {create: () => ({get: httpGet, post: httpPost})},
}));
jest.unstable_mockModule('react-native', () => ({
  NativeModules: {
    RNMediaStore: {
      getPlayList: scan,
      searchMusic: searchMedia,
      getEntityTracks: entityTracks,
      getRecentMusic: recent,
      getAudio,
      getLyrics,
      getArtWork,
      deleteAudio,
    },
    RewindCookies: {get: cookieGet, clear: cookieClear},
    RNCrypto: {
      weapi,
      eapi,
      decodeBase64: (values: string[]) =>
        values.map((value) => Buffer.from(value, 'base64').toString()),
    },
  },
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
const uiRuntime = await import('../host/shared/rewind-ui/runtime');
const {default: neteaseFacade} = await import('../host/shared/catalog-ui/services/netease');
const {default: qqmusicFacade} = await import('../host/shared/catalog-ui/services/qqmusic');
const contexts: Context[] = [];
const unbinders: (() => void)[] = [];

beforeEach(() => {
  scan.mockReset();
  searchMedia.mockReset();
  entityTracks.mockReset();
  recent.mockReset();
  getAudio
    .mockReset()
    .mockResolvedValue({uri: 'content://media/external/audio/media/42', mimeType: 'audio/mpeg'});
  getArtWork.mockReset().mockResolvedValue('file:///artwork.jpg');
  deleteAudio.mockReset().mockResolvedValue(true);
  check.mockReset().mockResolvedValue(true);
  permission.mockReset().mockResolvedValue('denied');
  cookieGet.mockReset().mockResolvedValue({});
  cookieClear.mockReset().mockResolvedValue(true);
  weapi.mockReset().mockResolvedValue({params: 'cipher', encSecKey: 'key'});
  eapi.mockReset().mockResolvedValue('cipher');
  httpGet.mockReset();
  httpPost.mockReset();
});
afterEach(async () => {
  for (const unbind of unbinders.splice(0)) unbind();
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

test('本地音源按媒体 ID 读取逐字歌词，不接受路径参数', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  const source = ctx.sources.get(local.name)!;
  getLyrics.mockResolvedValueOnce({text: '[00:01.00]<00:01.00>天<00:02.00>', embedded: false});
  const result = await source.lyrics!('42', {signal: signal()});
  expect(result.lyric[0].words).toEqual([{text: '天', startMs: 1000, endMs: 2000}]);
  await expect(source.lyrics!('../1', {signal: signal()})).rejects.toThrow('标识无效');
  expect(getLyrics).toHaveBeenCalledTimes(1);
  getLyrics.mockResolvedValueOnce({text: '[副歌]\r\n纯文本', embedded: true});
  expect((await source.lyrics!('43', {signal: signal()})).lyric).toEqual([
    {txt: '[副歌]'},
    {txt: '纯文本'},
  ]);
});

test('QQ 同次请求逐行和逐字歌词，使用同曲明文时间轴，保留逐行译文', async () => {
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const catalog = officialCatalog(ctx.sources.get(qqmusic.manifest.id));
  if (catalog?.kind !== 'qqmusic') throw new Error('缺少 QQ 音乐目录');
  const fetch = jest.spyOn(globalThis, 'fetch');
  const data = {
    songID: 1,
    qrc: 0,
    crypt: 0,
    lyric: Buffer.from('[00:01]逐行').toString('base64'),
    trans: Buffer.from('[00:01]Line').toString('base64'),
  };
  for (const [text, expected] of [
    ['[1000,200]字(1000,200)', '字'],
    ['E5D94A70', '逐行'],
  ]) {
    fetch.mockResolvedValueOnce(
      response({
        code: 0,
        req_0: {code: 0, data},
        req_1: {code: 0, data: {...data, qrc: 1, lyric: text}},
      }),
    );
    const result = await catalog.api.getLyric(1);
    expect(result.lyric[0].txt).toBe(expected);
    expect(result.trans[0].txt).toBe('Line');
  }
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
    req_0: {param: {qrc: 0}},
    req_1: {param: {qrc: 1, crypt: 0}},
  });
});

test('QQ 收藏歌单先检查业务码，拒绝时保留原因，成功时验证列表', async () => {
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const catalog = officialCatalog(ctx.sources.get(qqmusic.manifest.id));
  if (catalog?.kind !== 'qqmusic') throw new Error('缺少 QQ 音乐目录');
  const fetch = jest.spyOn(globalThis, 'fetch');
  try {
    fetch.mockResolvedValueOnce(response({code: -1, msg: '', data: {}}));
    await expect(catalog.api.user_created_list('123')).rejects.toThrow(
      'QQ 音乐拒绝读取收藏歌单（业务码 -1）',
    );
    fetch.mockResolvedValueOnce(response({code: 0, subcode: 1000, msg: '请重新登录'}));
    await expect(catalog.api.user_created_list('123')).rejects.toThrow('业务码 1000）：请重新登录');
    fetch.mockResolvedValueOnce(response({code: 0, data: {}}));
    await expect(catalog.api.user_created_list('123')).rejects.toThrow('服务响应格式无效');
    const lists = [{dissid: '123', dissname: '歌单'}];
    fetch.mockResolvedValueOnce(response({code: 0, data: {cdlist: lists}}));
    await expect(catalog.api.user_created_list('123')).resolves.toEqual(lists);
  } finally {
    fetch.mockRestore();
  }
});

test('QQ 歌单按公开标识分页读取，保留曲目顺序并报告内层业务错误', async () => {
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const playlists = ctx.sources.get(qqmusic.manifest.id)!.playlists!;
  const fetch = jest.spyOn(globalThis, 'fetch');
  const options = {signal: signal()};
  try {
    for (const mid of ['first', 'last']) {
      fetch.mockResolvedValueOnce(
        qq({code: 0, total_song_num: 2, songlist: [{mid, name: mid, singer: []}]}),
      );
    }
    const tracks = await playlists.tracks('8901234567', options);
    expect(tracks.map(({ref}) => ref.trackId)).toEqual(['first', 'last']);
    expect(fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).req_0)).toEqual(
      [0, 1].map((offset) => ({
        module: 'music.srfDissInfo.DissInfo',
        method: 'CgiGetDiss',
        param: expect.objectContaining({disstid: 8901234567, song_begin: offset}),
      })),
    );
    fetch.mockResolvedValueOnce(
      qq({code: -100006, msg: '歌单已失效', total_song_num: 0, songlist: []}),
    );
    await expect(playlists.tracks('8901234567', options)).rejects.toThrow('歌单已失效');
    await expect(playlists.tracks('9007199254740993', options)).rejects.toThrow('标识无效');
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    fetch.mockRestore();
  }
});

test('网易喜爱按当前账号写入并读回，账号变化或未读到变更均报错', async () => {
  const ctx = await runtime();
  await ctx.use(netease).await();
  const favorites = ctx.sources.get(netease.manifest.id)!.favorites!;
  const options = {accountId: '42', signal: signal()};
  const track = {ref: {sourceId: netease.manifest.id, trackId: '55'}, title: '测试', artists: []};
  httpPost.mockResolvedValueOnce({data: {code: 200, profile: {userId: 43}}});
  await expect(favorites.set!(track, true, options)).rejects.toThrow('登录');
  expect(httpGet).not.toHaveBeenCalled();
  const user = {data: {code: 200, profile: {userId: 42}}};
  httpPost.mockResolvedValueOnce(user).mockResolvedValueOnce({data: {code: 200, ids: []}});
  httpGet.mockResolvedValue({data: {code: 200}});
  await expect(favorites.set!(track, true, options)).rejects.toThrow('尚未确认');
  httpPost.mockResolvedValueOnce(user).mockResolvedValueOnce({data: {code: 200, ids: [55]}});
  await expect(favorites.set!(track, true, options)).resolves.toBeUndefined();
});

test('QQ 音乐提供账号喜爱读取能力，拒绝账号变更和未知状态', async () => {
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  cookieGet.mockResolvedValue({
    qqmusic_uin: {name: 'qqmusic_uin', value: '456'},
    qm_keyst: {name: 'qm_keyst', value: 'session'},
  });
  const favorites = ctx.sources.get(qqmusic.manifest.id)!.favorites!;
  const track = {
    ref: {sourceId: qqmusic.manifest.id, trackId: 'songMid'},
    title: '歌',
    artists: [],
    catalogTrack: {id: 789},
  };
  const options = {signal: signal(), accountId: '456'};
  const fetch = jest.spyOn(globalThis, 'fetch');
  try {
    fetch.mockResolvedValueOnce(qq({m_fan: {}}));
    await expect(favorites.has(track, options)).rejects.toThrow('未返回');
    await expect(favorites.has(track, {...options, accountId: 'other'})).rejects.toThrow('登录');
    fetch.mockResolvedValueOnce(qq({m_fan: {songMid: true}}));
    await expect(favorites.has(track, options)).resolves.toBe(true);
    for (const liked of [true, false]) {
      fetch.mockResolvedValueOnce(qq({track_info: {mid: 'songMid', id: 789, type: 0}}));
      fetch.mockResolvedValueOnce(qq({retCode: 0}));
      fetch.mockResolvedValueOnce(qq({m_fan: {songMid: liked}}));
      await favorites.set!(track, liked, options);
      const call = JSON.parse(String(fetch.mock.calls.at(-2)?.[1]?.body)).req_0;
      expect(call).toMatchObject({
        method: liked ? 'AddSonglist' : 'DelSonglist',
        param: {dirId: 201, v_songInfo: [{songId: 789, songType: 0}]},
      });
    }
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).req_0.param.v_songMid).toEqual([
      'songMid',
    ]);
  } finally {
    fetch.mockRestore();
  }
});

test('网易云歌单使用平台返回的身份，拒绝跨源曲目与非本人歌单', async () => {
  const ctx = await runtime();
  await ctx.use(netease).await();
  const lists = ctx.sources.get(netease.manifest.id)!.playlists!;
  const options = {signal: signal()};
  const login = {data: {code: 200, profile: {userId: 42}}};
  httpPost.mockResolvedValueOnce(login);
  httpPost.mockResolvedValueOnce({data: {code: 200, playlist: {id: 95, name: '练习'}}});
  expect(await lists.create!(' 练习 ', options)).toMatchObject({id: '95', title: '练习'});
  expect(JSON.parse(weapi.mock.calls[0][0])).toMatchObject({name: '练习', privacy: 10});
  await expect(lists.add!('95', [{sourceId: 'another', trackId: '1'}], options)).rejects.toThrow(
    '同一音源',
  );
  expect(httpPost).toHaveBeenCalledTimes(2);
  const track = {sourceId: netease.manifest.id, trackId: '1'};
  httpPost.mockResolvedValueOnce(login);
  httpPost.mockResolvedValueOnce({data: {code: 200, playlist: [{id: 95, userId: 41}]}});
  await expect(lists.add!('95', [track], options)).rejects.toThrow('无权编辑');
  expect(httpGet).not.toHaveBeenCalled();
  httpPost.mockResolvedValueOnce(login);
  httpPost.mockResolvedValueOnce({data: {code: 200, playlist: [{id: 95, userId: 42}]}});
  httpGet.mockResolvedValueOnce({data: {code: 500, message: '平台拒绝'}});
  await expect(lists.add!('95', [track], options)).rejects.toThrow('平台拒绝');
  await expect(lists.remove!('95', [{...track, sourceId: 'other'}], options)).rejects.toThrow(
    '同一音源',
  );
  httpPost.mockResolvedValueOnce(login);
  httpPost.mockResolvedValueOnce({data: {code: 200, playlist: [{id: 95, userId: 8}]}});
  await expect(lists.remove!('95', [track], options)).rejects.toThrow('无权编辑');
  httpPost.mockResolvedValueOnce(login);
  httpPost.mockResolvedValueOnce({data: {code: 200, playlist: [{id: 95, userId: 42}]}});
  httpGet.mockResolvedValueOnce({data: {code: 200}});
  await lists.remove!('95', [track], options);
  expect(httpGet.mock.lastCall?.[0]).toContain('op=del&pid=95');
});

test('QQ 创建校验两层业务码，加歌使用本人目录号，保留部分成功的数量', async () => {
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const lists = ctx.sources.get(qqmusic.manifest.id)!.playlists!;
  expect(lists.remove).toBeUndefined();
  const options = {signal: signal()};
  const fetch = jest.spyOn(globalThis, 'fetch');
  try {
    await expect(lists.create!('练习', options)).rejects.toThrow('登录');
    expect(fetch).not.toHaveBeenCalled();
    cookieGet.mockResolvedValue({
      qqmusic_uin: {name: 'qqmusic_uin', value: '456'},
      qm_keyst: {name: 'qm_keyst', value: 'session'},
    });
    const item = {tid: '290001', dirId: 12, dirName: '练习'};
    fetch.mockResolvedValueOnce(qq({retCode: 8, result: item}));
    await expect(lists.create!('练习', options)).rejects.toThrow('8');
    fetch.mockResolvedValueOnce(qq({retCode: 0, result: item}));
    expect(await lists.create!('练习', options)).toEqual({
      id: '290001',
      title: '练习',
      writable: true,
    });
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).req_0.param.dirShow).toBe(2);
    fetch.mockResolvedValueOnce(qq({v_playlist: [{...item, uin: '456'}]}));
    fetch.mockResolvedValueOnce(qq({track_info: {mid: 'mid1', id: 301, type: 13}}));
    fetch.mockResolvedValueOnce(qq({retCode: 0}));
    fetch.mockResolvedValueOnce(qq({track_info: {mid: 'mid2', id: 302, type: 0}}));
    fetch.mockResolvedValueOnce(response({code: 0, req_0: {code: 80105, data: {retCode: 0}}}));
    const refs = ['mid1', 'mid2'].map((trackId) => ({sourceId: qqmusic.manifest.id, trackId}));
    await expect(lists.add!('290001', refs, options)).rejects.toThrow('已加入 1/2');
    expect(JSON.parse(String(fetch.mock.calls[4][1]?.body)).req_0).toMatchObject({
      method: 'AddSonglist',
      param: {dirId: 12, tid: 290001, v_songInfo: [{songId: 301, songType: 13}]},
    });
    fetch.mockResolvedValueOnce(qq({v_playlist: [{...item, dirId: 201, uin: '456'}]}));
    await expect(lists.add!('290001', refs, options)).rejects.toThrow('无权编辑');
  } finally {
    fetch.mockRestore();
  }
});

test('本地音源直接查询媒体库，以记录 ID 生成播放资源并明确拒绝缺失权限', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  searchMedia.mockResolvedValue({
    data: [{id: '42', title: '晨光', singer: '歌手', album: '专辑', duration: 120000}],
  });
  const source = ctx.sources.get(local.manifest.id)!;
  expect(await source.search('歌手', {signal: signal()})).toMatchObject({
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
  expect(searchMedia.mock.calls).toEqual([['歌手', '0']]);
  expect(scan).not.toHaveBeenCalled();
});

test('聚合搜索和跨源匹配跳过未授权的设备媒体库，不弹出系统权限请求', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  check.mockResolvedValue(false);
  const source = ctx.sources.get(local.manifest.id)!;
  for (const query of ['歌名', '']) {
    expect(await source.search(query, {signal: signal(), requestPermission: false})).toEqual({
      tracks: [],
    });
  }
  expect(permission).not.toHaveBeenCalled();
  expect(scan).not.toHaveBeenCalled();
  expect(searchMedia).not.toHaveBeenCalled();
});

test('设备音源在曲目和播放器元数据中去掉系统的未知字段占位值', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  searchMedia.mockResolvedValueOnce({
    data: [{id: '43', title: '钢琴', singer: '<unknown>', album: '<unknown>', duration: 32000}],
  });
  const source = ctx.sources.get(local.manifest.id)!;
  const {tracks} = await source.search('钢琴', {signal: signal()});
  expect(tracks[0]).toMatchObject({
    artists: [],
    album: '',
    catalogTrack: {singer: '', artists: [], album: ''},
  });
});

test('本地音乐关键词分页按最后交付的媒体 ID 续查', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  const source = ctx.sources.get(local.manifest.id)!;
  const matches = Array.from({length: 51}, (_, index) => ({
    id: String(index + 1),
    title: '100%_!',
    singer: '歌手',
    album: '专辑',
    duration: 90000,
  }));
  searchMedia
    .mockResolvedValueOnce({data: matches})
    .mockResolvedValueOnce({data: matches.slice(50)});
  const first = await source.search('100%_!', {signal: signal()});
  expect(first.tracks).toHaveLength(50);
  expect(first.cursor).toBe('50');
  const second = await source.search('100%_!', {cursor: first.cursor, signal: signal()});
  expect(second.tracks.map((item) => item.ref.trackId)).toEqual(['51']);
  expect(second.cursor).toBeUndefined();
  expect(searchMedia.mock.calls).toEqual([
    ['100%_!', '0'],
    ['100%_!', '50'],
  ]);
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

test('本地歌手和专辑按完整媒体 ID 查询，权限撤回时不发出查询', async () => {
  const ctx = await runtime();
  const fiber = ctx.use(local);
  await fiber.await();
  const source = ctx.sources.get(local.manifest.id)!;
  const id = '6292874584287381586';
  const row = {id: '42', title: '乐曲', singer: '同名', album: '同名', duration: 90000};
  entityTracks.mockResolvedValue({data: [row]});
  for (const kind of ['artist', 'album'] as const) {
    const tracks = await source.entityTracks!(kind, id, {signal: signal()});
    expect(tracks.map((track) => track.ref)).toEqual([
      {sourceId: local.manifest.id, trackId: '42'},
    ]);
  }
  check.mockResolvedValue(false);
  await expect(source.entityTracks!('artist', id, {signal: signal()})).rejects.toThrow('权限');
  expect(entityTracks.mock.calls).toEqual([
    ['artist', id],
    ['album', id],
  ]);
  expect(scan).not.toHaveBeenCalled();
  await fiber.dispose();
  await expect(source.entityTracks!('album', id, {signal: signal()})).rejects.toThrow('音源已停用');
});

test('本地媒体操作随音源撤回，已持有的服务也无法再次删除文件', async () => {
  const ctx = await runtime();
  const fiber = ctx.use(local);
  await fiber.await();
  const library = ctx.localMedia;
  expect(await library.artwork('7', {signal: signal()})).toBe('file:///artwork.jpg');
  expect(getArtWork).toHaveBeenCalledWith('7');
  await expect(library.remove('../42', {signal: signal()})).rejects.toThrow('本地曲目标识无效');
  expect(await library.remove('42', {signal: signal()})).toBe(true);
  await fiber.dispose();
  expect(ctx.get('localMedia')).toBeUndefined();
  await expect(library.remove('43', {signal: signal()})).rejects.toThrow('请求作用域已结束');
  expect(deleteAudio.mock.calls).toEqual([['42']]);
});

test('最近添加使用独立媒体查询，未授权时不主动申请权限', async () => {
  const ctx = await runtime();
  await ctx.use(local).await();
  const library = ctx.localMedia;
  check.mockResolvedValueOnce(false);
  await expect(library.recent!({signal: signal()})).resolves.toEqual([]);
  expect(permission).not.toHaveBeenCalled();
  expect(recent).not.toHaveBeenCalled();
  recent.mockResolvedValue({
    data: [{id: '7', title: '新曲目', singer: '歌手', album: '专辑', duration: 40000}],
  });
  await expect(library.recent!({signal: signal()})).resolves.toMatchObject([
    {ref: {sourceId: local.manifest.id, trackId: '7'}, title: '新曲目'},
  ]);
  expect(scan).not.toHaveBeenCalled();
});

test('网易云搜索携带专辑封面，空查询不联网并保留分页和平台错误', async () => {
  const ctx = await runtime();
  await ctx.use(netease).await();
  const source = ctx.sources.get(netease.manifest.id)!;
  expect(await source.search('', {signal: signal()})).toEqual({tracks: []});
  expect(httpPost).not.toHaveBeenCalled();
  httpPost.mockResolvedValueOnce({
    data: {
      code: 200,
      result: {
        songCount: 31,
        songs: [
          {
            id: 123,
            name: '歌曲',
            ar: [{name: '歌手'}],
            al: {name: '专辑', picUrl: 'http://p2.music.126.net/album.jpg'},
            album: {name: '专辑'},
            dt: 200000,
          },
        ],
      },
    },
  });
  const page = await source.search('关键词', {signal: signal(), cursor: '29'});
  expect(page.cursor).toBe('30');
  expect(page.tracks[0]).toMatchObject({
    ref: {sourceId: netease.manifest.id, trackId: '123'},
    artists: ['歌手'],
    album: '专辑',
    artwork: 'https://p2.music.126.net/album.jpg',
    durationMs: 200000,
  });
  expect(JSON.parse(weapi.mock.calls[0][0])).toMatchObject({
    s: '关键词',
    offset: 29,
    csrf_token: '',
  });
  expect(httpPost.mock.calls[0][0]).toBe('/weapi/cloudsearch/pc');
  httpPost.mockResolvedValueOnce({data: {code: 301, message: '请登录'}});
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('301 · 请登录');
  httpPost.mockRejectedValueOnce(new Error('HTTP 503'));
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('HTTP 503');
});

test('网易播放解析携带会话和配置音质，拒绝试听并每次重新获取资源', async () => {
  const ctx = await runtime();
  await ctx.use(netease).await();
  const source = ctx.sources.get(netease.manifest.id)!;
  cookieGet.mockResolvedValue({MUSIC_U: {name: 'MUSIC_U', value: 'authorized-session'}});
  httpPost.mockResolvedValueOnce({
    data: {
      code: 200,
      data: [{id: 123, code: 200, url: 'https://audio.example/first', freeTrialInfo: {start: 0}}],
    },
  });
  await expect(source.resolve('123', {signal: signal(), quality: 'standard'})).rejects.toThrow(
    '仅提供试听',
  );
  expect(JSON.parse(eapi.mock.calls[0][1])).toMatchObject({level: 'standard'});
  httpPost.mockResolvedValueOnce({
    data: {
      code: 200,
      data: [{id: 123, code: 200, url: 'http://audio.example/second', freeTrialInfo: null}],
    },
  });
  expect(await source.resolve('123', {signal: signal(), quality: 'high'})).toEqual({
    kind: 'media.uri',
    payload: {uri: 'https://audio.example/second'},
  });
  expect(httpPost).toHaveBeenCalledTimes(2);
  expect(eapi.mock.calls[1][0]).toBe('/api/song/enhance/player/url/v1');
  expect(JSON.parse(eapi.mock.calls[1][1])).toMatchObject({ids: '[123]', level: 'exhigh'});
  expect(httpPost.mock.calls[1][2].headers.Cookie).toContain('MUSIC_U=authorized-session');
});

test('QQ 搜索沿用服务器会话和游标，缺失曲目不是空结果', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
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
              album: {pmid: '0030lak94GN5Ad_0', title: ''},
              interval: 123,
            },
          ],
        },
      },
    }),
  );
  const first = await source.search('关键词', {signal: signal()});
  expect(first.tracks[0].durationMs).toBe(123000);
  expect(first.tracks[0].album).toBeUndefined();
  expect(first.tracks[0].catalogTrack?.album).toEqual({pmid: '0030lak94GN5Ad_0', title: ''});
  fetch.mockResolvedValueOnce(
    qq({meta: {sid: 'search-session', nextpage: -1, nextpage_start: {song: -1}, ret: 0}, body: {}}),
  );
  expect(await source.search('关键词', {signal: signal(), cursor: first.cursor})).toEqual({
    tracks: [],
    cursor: undefined,
  });
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).req_0.param).toMatchObject({
    searchid: 'search-session',
    page_id: 7,
    page_start: {song: 31},
  });
  expect(fetch.mock.calls[1][1]?.credentials).toBe('include');
  fetch.mockResolvedValueOnce(
    qq({meta: {sid: 'search-session', nextpage: 8, nextpage_start: {song: 50}, ret: 0}, body: {}}),
  );
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('响应缺少歌曲列表');
});

test('停用音源取消正在执行的请求，旧目录与音源引用不能再发起请求', async () => {
  let requestSignal: AbortSignal;
  let began!: () => void;
  const entered = new Promise<void>((resolve) => {
    began = resolve;
  });
  httpPost.mockImplementation(
    (_url, _body, options) =>
      new Promise((_resolve, reject) => {
        requestSignal = options.signal;
        began();
        requestSignal.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      }),
  );
  const ctx = await runtime();
  const fiber = ctx.use(netease);
  await fiber.await();
  const source = ctx.sources.get(netease.manifest.id)!;
  const catalog = officialCatalog(source);
  if (catalog?.kind !== 'netease') throw new Error('网易目录未注册');
  const pending = expect(source.search('关键词', {signal: signal()})).rejects.toThrow('aborted');
  await entered;
  await fiber.dispose();
  await pending;
  expect(requestSignal!.aborted).toBe(true);
  expect(ctx.sources.get(netease.manifest.id)).toBeUndefined();
  await expect(source.search('关键词', {signal: signal()})).rejects.toThrow('音源已停用');
  expect(() => catalog.api.search({keywords: '旧目录'})).toThrow('请求作用域已结束');
  expect(httpPost).toHaveBeenCalledTimes(1);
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

test('网易扫码沿用 EAPI 加密、原生会话和业务状态，接受会话后退出清理平台 Cookie', async () => {
  const ctx = await runtime();
  await ctx.use(netease).await();
  const catalog = officialCatalog(ctx.sources.get(netease.manifest.id));
  if (catalog?.kind !== 'netease') throw new Error('网易目录未注册');
  cookieGet.mockResolvedValue({
    MUSIC_U: {name: 'MUSIC_U', value: 'authorized-session'},
    __csrf: {name: '__csrf', value: 'csrf'},
  });
  httpPost.mockResolvedValueOnce({data: {code: 200, unikey: 'qr-key'}});
  expect(await catalog.api.login_qr_key()).toMatchObject({unikey: 'qr-key'});
  expect(eapi.mock.calls[0][0]).toBe('/api/login/qrcode/unikey');
  const body = JSON.parse(eapi.mock.calls[0][1]);
  expect(body).toMatchObject({type: 3, e_r: false});
  expect(JSON.parse(body.header)).toMatchObject({
    MUSIC_U: 'authorized-session',
    __csrf: 'csrf',
    os: 'android',
    appver: '9.5.61',
  });
  expect(httpPost.mock.calls[0][0]).toBe(
    'https://interface3.music.163.com/eapi/login/qrcode/unikey',
  );
  expect(httpPost.mock.calls[0][1]).toBe('params=cipher');
  httpPost.mockResolvedValueOnce({data: {code: 802, message: '等待授权'}});
  expect(await catalog.api.login_qr_check('qr-key')).toMatchObject({
    code: 802,
    message: '等待授权',
  });
  expect(eapi.mock.calls[1][0]).toBe('/api/login/qrcode/client/login');
  expect(JSON.parse(eapi.mock.calls[1][1])).toMatchObject({key: 'qr-key', type: 3});
  httpPost.mockResolvedValueOnce({data: {code: 200, profile: {userId: 42}, account: {id: 42}}});
  expect(await catalog.api.acceptWebSession()).toMatchObject({profile: {userId: 42}});
  httpPost.mockResolvedValueOnce({data: {code: 200}});
  await catalog.api.login_out();
  expect(httpPost.mock.calls[3][0]).toBe('/weapi/logout');
  expect(cookieClear.mock.calls.map(([origin]) => origin)).toEqual([
    'https://music.163.com',
    'https://interface3.music.163.com',
  ]);
});

test('停用网易插件后晚到的原生加密结果不能继续发出网络请求', async () => {
  let complete!: (value: {params: string; encSecKey: string}) => void;
  let began!: () => void;
  const entered = new Promise<void>((resolve) => {
    began = resolve;
  });
  weapi.mockImplementation(() => {
    began();
    return new Promise((resolve) => {
      complete = resolve;
    });
  });
  const ctx = await runtime();
  const fiber = ctx.use(netease);
  await fiber.await();
  const catalog = officialCatalog(ctx.sources.get(netease.manifest.id));
  if (catalog?.kind !== 'netease') throw new Error('网易目录未注册');
  const pending = expect(catalog.api.search({keywords: '歌曲'})).rejects.toThrow();
  await entered;
  await fiber.dispose();
  complete({params: 'late', encSecKey: 'late'});
  await pending;
  expect(httpPost).not.toHaveBeenCalled();
});

test('QQ 播放在插件账号作用域内携带音乐授权，退出清除平台会话', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const source = ctx.sources.get(qqmusic.manifest.id)!;
  const catalog = officialCatalog(source);
  if (catalog?.kind !== 'qqmusic') throw new Error('QQ 目录未注册');
  const session = await catalog.api.acceptWebSession('qqmusic_uin=456; qm_keyst=secret=value');
  expect(await catalog.api.getSession()).toEqual(session);
  expect(session.token).not.toBe(5381);
  expect(catalog.api.parseSession('uin=o000123; qqmusic_key=W_Xtest').loginType).toBe(1);
  await expect(catalog.api.acceptWebSession('uin=o000123')).rejects.toThrow('音乐授权会话');
  fetch.mockResolvedValueOnce(
    qq({track_info: {mid: 'track-mid', type: 0, file: {media_mid: 'media-mid'}}}),
  );
  fetch.mockResolvedValueOnce(
    qq({
      sip: ['http://192.0.2.7/', 'http://audio.example/', 'https://audio.example/'],
      midurlinfo: [{result: 0, purl: 'authorized.mp3'}],
    }),
  );
  expect(await source.resolve('track-mid', {signal: signal(), quality: 'high'})).toEqual({
    kind: 'media.uri',
    payload: {uri: 'https://audio.example/authorized.mp3'},
  });
  for (const [, options] of fetch.mock.calls) {
    const body = JSON.parse(String(options?.body));
    expect(body.comm).toMatchObject({
      uin: '456',
      qq: '456',
      authst: 'secret=value',
      tmeLoginType: 2,
      g_tk: session.token,
    });
    expect(options?.headers).toMatchObject({Cookie: session.cookies});
  }
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).req_0.param).toMatchObject({
    filename: ['M800media-mid.mp3'],
    uin: '456',
  });
  await catalog.api.logout();
  expect((await catalog.api.getSession()).musicKey).toBe('');
  expect(cookieClear.mock.calls.map(([origin]) => origin)).toEqual([
    'https://y.qq.com',
    'https://u.y.qq.com',
  ]);
});

test('QQ 调度仅返回 HTTP 时沿用平台地址的协议与授权参数', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const source = ctx.sources.get(qqmusic.manifest.id)!;
  fetch.mockResolvedValueOnce(
    qq({track_info: {mid: 'track-mid', type: 0, file: {media_mid: 'media-mid'}}}),
  );
  fetch.mockResolvedValueOnce(qq({midurlinfo: [{result: 0, purl: 'authorized.mp3?vkey=test'}]}));
  fetch.mockResolvedValueOnce(qq({sip: ['http://192.0.2.7/', 'http://cdn.example/']}));
  expect(await source.resolve('track-mid', {signal: signal()})).toEqual({
    kind: 'media.uri',
    payload: {uri: 'http://cdn.example/authorized.mp3?vkey=test'},
  });
});

test('QQ 切换账号取消旧账号目录请求，新账号仍可发起独立请求', async () => {
  const fetch = jest.spyOn(globalThis, 'fetch');
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const catalog = officialCatalog(ctx.sources.get(qqmusic.manifest.id));
  if (catalog?.kind !== 'qqmusic') throw new Error('QQ 目录未注册');
  await catalog.api.acceptWebSession('qqmusic_uin=1; qm_keyst=first');
  let requestSignal: RequestInit['signal'];
  let began!: () => void;
  const entered = new Promise<void>((resolve) => {
    began = resolve;
  });
  fetch.mockImplementationOnce(
    (_url, options) =>
      new Promise((_resolve, reject) => {
        requestSignal = options?.signal;
        requestSignal?.addEventListener('abort', () => reject(new Error('aborted')));
        began();
      }),
  );
  const pending = expect(catalog.api.searchSongPage('歌曲')).rejects.toMatchObject({
    name: 'AbortError',
  });
  await entered;
  await catalog.api.acceptWebSession('qqmusic_uin=2; qm_keyst=second');
  await pending;
  expect(requestSignal!.aborted).toBe(true);
  fetch.mockResolvedValueOnce(
    qq({meta: {sid: 'new', nextpage: -1, nextpage_start: {song: -1}, ret: 0}, body: {}}),
  );
  await catalog.api.searchSongPage('新账号');
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).comm).toMatchObject({
    uin: '2',
    authst: 'second',
  });
});

test.each(['netease', 'qqmusic'] as const)(
  '%s 目录随界面停用取消，独立消费者继续，重启后旧方法不能借用新作用域',
  async (platform) => {
    const ctx = await runtime();
    const plugin = platform === 'netease' ? netease : qqmusic;
    await ctx.use(plugin).await();
    const source = ctx.sources.get(plugin.manifest.id)!;
    const catalog = officialCatalog(source)!;
    const unbind = uiRuntime.bindContext(ctx);
    unbinders.push(unbind);
    const requests: {signal: AbortSignal; complete(): void}[] = [];
    let entered!: () => void;
    const bothEntered = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const emptyNetease = {data: {code: 200, result: {songCount: 0, songs: []}}};
    const emptyQQ = () =>
      qq({meta: {sid: 'search', nextpage: -1, nextpage_start: {song: -1}, ret: 0}, body: {}});
    // 保留不响应 abort 的回调，验证取消后迟到结果也不能交付。
    httpPost.mockImplementation(
      (_url, _body, options) =>
        new Promise((resolve) => {
          requests.push({signal: options.signal, complete: () => resolve(emptyNetease)});
          if (requests.length === 2) entered();
        }),
    );
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, options) =>
        new Promise((resolve) => {
          requests.push({
            signal: options!.signal as AbortSignal,
            complete: () => resolve(emptyQQ()),
          });
          if (requests.length === 2) entered();
        }),
    );
    const oldMethod =
      catalog.kind === 'netease' ? neteaseFacade.search : qqmusicFacade.searchSongPage;
    const delivered = jest.fn();
    const uiRequest =
      catalog.kind === 'netease'
        ? neteaseFacade.search({keywords: '界面'})
        : qqmusicFacade.searchSongPage('界面');
    const cancelled = expect(uiRequest.then(delivered)).rejects.toThrow('倒带界面插件已停用');
    const other = new AbortController();
    const independent =
      catalog.kind === 'netease'
        ? catalog.api.withSignal(other.signal).search({keywords: '另一个插件'})
        : catalog.api.withSignal(other.signal).searchSongPage('另一个插件');
    await bothEntered;
    uiRuntime.abortConsumer();
    await cancelled;
    expect(requests[0].signal.aborted).toBe(true);
    expect(requests[1].signal.aborted).toBe(false);
    expect(other.signal.aborted).toBe(false);
    expect(ctx.sources.get(plugin.manifest.id)).toBe(source);
    requests.forEach((request) => request.complete());
    await independent;
    expect(delivered).not.toHaveBeenCalled();

    unbind();
    unbinders.push(uiRuntime.bindContext(ctx));
    expect(() => Reflect.apply(oldMethod, undefined, [])).toThrow('倒带界面插件已停用');
    httpPost.mockResolvedValueOnce(emptyNetease);
    fetch.mockResolvedValueOnce(emptyQQ());
    if (catalog.kind === 'netease') await neteaseFacade.search({keywords: '重启'});
    else await qqmusicFacade.searchSongPage('重启');
    expect(platform === 'netease' ? httpPost : fetch).toHaveBeenCalledTimes(3);
  },
);

test('消费者在原生加密回调前取消时立即拒绝，晚到回调不能发出请求', async () => {
  const ctx = await runtime();
  await ctx.use(netease).await();
  const catalog = officialCatalog(ctx.sources.get(netease.manifest.id));
  if (catalog?.kind !== 'netease') throw new Error('网易目录未注册');
  let complete!: (value: {params: string; encSecKey: string}) => void;
  let entered!: () => void;
  const began = new Promise<void>((resolve) => {
    entered = resolve;
  });
  weapi.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
        entered();
      }),
  );
  const consumer = new AbortController();
  const child = new AbortController();
  const api = catalog.api.withSignal(consumer.signal).withSignal(child.signal);
  const cancelled = expect(api.search({keywords: '歌曲'})).rejects.toMatchObject({
    name: 'AbortError',
  });
  await began;
  consumer.abort();
  await cancelled;
  complete({params: 'late', encSecKey: 'late'});
  await Promise.resolve();
  expect(httpPost).not.toHaveBeenCalled();
  expect(child.signal.aborted).toBe(false);
  expect(() => api.search({keywords: '旧引用'})).toThrow();
  httpPost.mockResolvedValueOnce({data: {code: 200, result: {songCount: 0, songs: []}}});
  await catalog.api.search({keywords: '独立调用'});
  expect(httpPost).toHaveBeenCalledTimes(1);
});

test('QQ 消费者退出后迟到的原生 Cookie 不能保存账号', async () => {
  const ctx = await runtime();
  await ctx.use(qqmusic).await();
  const catalog = officialCatalog(ctx.sources.get(qqmusic.manifest.id));
  if (catalog?.kind !== 'qqmusic') throw new Error('QQ 目录未注册');
  const consumer = new AbortController();
  const completions: ((value: Record<string, {name: string; value: string}>) => void)[] = [];
  cookieGet.mockImplementation(
    () =>
      new Promise((resolve) => {
        completions.push(resolve);
      }),
  );
  const api = catalog.api.withSignal(consumer.signal);
  const pending = expect(api.acceptWebSession()).rejects.toMatchObject({name: 'AbortError'});
  consumer.abort();
  await pending;
  for (const complete of completions)
    complete({
      qqmusic_uin: {name: 'qqmusic_uin', value: '123'},
      qm_keyst: {name: 'qm_keyst', value: 'late'},
    });
  await Promise.resolve();
  cookieGet.mockResolvedValue({});
  expect((await catalog.api.getSession()).musicKey).toBe('');
  expect(cookieClear).not.toHaveBeenCalled();
});
