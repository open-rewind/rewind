import {jest} from '@jest/globals';
import {Context} from '@openrewind/core';
import type {NeteaseCatalog, QQMusicCatalog, SourceCatalog} from '@openrewind/music/catalog';
import * as music from '../../music-services';
import * as crossSource from '../../cross-source';
import parseLyric from '../../shared/rewind-ui/utils/parseLyric';
import {bindContext} from '../../shared/rewind-ui/runtime';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
const search = jest.fn<() => Promise<{code: number; result: {songs: TrackFields[]}}>>();
const lyric = jest.fn<() => Promise<unknown>>();
const qqSearch = jest.fn<() => Promise<TrackFields[]>>();
const qqLyric =
  jest.fn<
    () => Promise<{lyric: ReturnType<typeof parseLyric>; trans: ReturnType<typeof parseLyric>}>
  >();
jest.unstable_mockModule('../../shared/catalog-ui/services', () => ({
  Netease: {search, lyric},
  QQMusic: {searchSong: qqSearch, getLyric: qqLyric},
}));
jest.unstable_mockModule('../../shared/rewind-ui/utils', () => ({parseLyric}));
const {default: lyrics} = await import('./lyrics');
const info: ReturnType<typeof extractFullInfo> = {
  song: 'Hello',
  album: '',
  singer: 'Adele',
  api: 'local',
  uid: 1,
  img: '',
  alias: undefined,
  qqAlbumId: undefined,
  localAlbumId: undefined,
};
beforeEach(() => {
  jest.clearAllMocks();
  qqSearch.mockResolvedValue([]);
});

test('本地歌词不因时长相近或首项位置选择错误歌手或现场版本', async () => {
  search.mockResolvedValue({
    code: 200,
    result: {
      songs: [
        {id: 1, name: 'Hello (Live)', ar: [{name: 'Adele'}], dt: 295000},
        {id: 2, name: 'Hello', ar: [{name: '其他歌手'}], dt: 295000},
      ],
    },
  });
  const ctx = new Context();
  await ctx.use(music).await();
  const netease = {search, lyric, withSignal: () => netease} as unknown as NeteaseCatalog;
  const qqmusic = {
    searchSong: qqSearch,
    getLyric: qqLyric,
    withSignal: () => qqmusic,
  } as unknown as QQMusicCatalog;
  function add(id: string, catalog: SourceCatalog) {
    ctx.sources.register({
      id,
      name: id,
      catalog,
      async search() {
        return {tracks: []};
      },
      async resolve() {
        throw new Error('该测试仅读取歌词');
      },
    });
  }
  add('org.openrewind.netease', {kind: 'netease', api: netease});
  add('org.openrewind.qqmusic', {kind: 'qqmusic', api: qqmusic});
  const matching = ctx.use(crossSource);
  await matching.await();
  const unbind = bindContext(ctx);
  try {
    const device = {
      title: 'Hello',
      singer: 'Adele',
      duration: 295000,
      sourceRef: {sourceId: 'org.openrewind.local', trackId: '42'},
    };
    ctx.sources.register({
      id: device.sourceRef.sourceId,
      name: 'local',
      async search() {
        return {tracks: []};
      },
      async resolve() {
        throw new Error('该测试仅读取歌词');
      },
      async lyrics() {
        return {lyric: [], hasTrans: false};
      },
    });
    await expect(lyrics.getLyric({api: 'local', obj: info, songItem: device})).resolves.toEqual({
      lyric: [],
      hasTrans: false,
    });
    expect(search).not.toHaveBeenCalled();
    expect(qqSearch).not.toHaveBeenCalled();
    const input = {
      api: 'local',
      matchDeviceLyrics: true,
      obj: info,
      songItem: device,
    };
    await expect(lyrics.getLyric(input)).resolves.toEqual({lyric: [], hasTrans: false});
    expect(lyric).not.toHaveBeenCalled();
    expect(qqSearch).toHaveBeenCalledTimes(1);
    await matching.dispose();
    await expect(lyrics.getLyric(input)).resolves.toEqual({lyric: [], hasTrans: false});
    expect(qqSearch).toHaveBeenCalledTimes(1);
  } finally {
    unbind();
    await ctx.fiber.dispose();
  }
});

test('网易云优先使用逐字轨道，将译文和罗马音对齐到演唱时间', async () => {
  const input = {api: 'netEase' as const, obj: info, songItem: {id: 1}};
  const lrc = {lyric: '[00:02.00]逐行'};
  lyric.mockResolvedValue({
    code: 200,
    lrc,
    yrc: {lyric: '[1000,600](1000,200,0)明(1200,400,0)天'},
    ytlrc: {lyric: '[00:01.00]Tomorrow'},
    yromalrc: {lyric: '[00:01.00]ming tian'},
  });
  const result = await lyrics.getLyric(input);
  expect(result.hasTrans).toBe(true);
  expect(result.lyric[0]).toMatchObject({
    txt: '明天',
    total: 1,
    trans: {txt: 'Tomorrow'},
    romanization: 'ming tian',
  });
  expect(result.lyric[0].words).toHaveLength(2);
  lyric.mockResolvedValue({code: 200, lrc, yrc: {lyric: ''}, tlyric: {lyric: '[00:02.10]Line'}});
  expect((await lyrics.getLyric(input)).lyric).toMatchObject([{txt: '逐行', trans: {txt: 'Line'}}]);
});

test('QQ 歌词跳过零秒的歌名与歌手标题，保留正文和翻译', async () => {
  qqLyric.mockResolvedValue({
    lyric: parseLyric('[00:00.00]Hello - 歌手\n[00:03.00]Hello'),
    trans: parseLyric('[00:03.00]你好'),
  });
  const result = await lyrics.getLyric({api: 'qqMusic', obj: info, songItem: {mid: 'mid'}});
  expect(result.lyric).toMatchObject([{txt: 'Hello', total: 3, trans: {txt: '你好'}}]);
});

test('纯音乐不触发跨平台匹配，翻译的小时间偏差按顺序匹配且不重复使用', async () => {
  lyric.mockResolvedValue({code: 200, nolyric: true});
  expect(await lyrics.getLyric({api: 'netEase', obj: info, songItem: {id: 1}})).toEqual({
    lyric: [],
    hasTrans: false,
  });
  expect(qqSearch).not.toHaveBeenCalled();
  qqLyric.mockResolvedValue({
    lyric: parseLyric('[00:01.00]Hello\n[00:01.15]Again'),
    trans: parseLyric('[00:01.10]你好'),
  });
  const result = await lyrics.getLyric({api: 'qqMusic', obj: info, songItem: {mid: 'mid'}});
  expect(result.hasTrans).toBe(true);
  expect(result.lyric[0].trans?.txt).toBe('你好');
  expect(result.lyric[1].trans).toBeUndefined();
});
