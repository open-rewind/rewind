import {jest} from '@jest/globals';
import type {LyricRow} from '../../shared/rewind-ui/utils/parseLyric';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {currentLyricIndex, getLyricIndex, lyricText} from './lyricPosition';

type Lyrics = {lyric: LyricRow[]; hasTrans: boolean};
const getLyric = jest.fn<() => Promise<Lyrics>>();
const getArtWork = jest.fn<() => Promise<string>>();
const updatePlayback = jest.fn();
const toast = jest.fn();
jest.unstable_mockModule('./lyrics', () => ({default: {getLyric}}));
jest.unstable_mockModule('../../shared/rewind-ui/native/mediaStore', () => ({
  default: {getArtWork},
}));
jest.unstable_mockModule('../../shared/rewind-ui/native/audioPlayer', () => ({
  default: {updatePlayback},
}));
jest.unstable_mockModule('../../shared/rewind-ui/native/toast', () => ({toast}));
const {default: Resources} = await import('./TrackResources');
const song = {id: 1, name: '歌曲'};

function createResources() {
  let current = 1;
  const setLyric = jest.fn();
  const setArtwork = jest.fn();
  const resources = new Resources({
    isCurrent: (request) => request === current,
    setLyric,
    setArtwork,
  });
  return {
    resources,
    setLyric,
    setArtwork,
    switchSong: () => {
      current++;
      resources.cancelLyrics();
    },
  };
}
beforeEach(() => {
  jest.clearAllMocks();
  getLyric.mockReset();
  getArtWork.mockReset();
});

test('切歌和取消后，旧歌词成功与失败均不能覆盖新歌词或显示旧错误', async () => {
  let completeOld!: (result: Lyrics) => void;
  let failOld!: (error: Error) => void;
  getLyric.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        completeOld = resolve;
      }),
  );
  getLyric.mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        failOld = reject;
      }),
  );
  getLyric.mockResolvedValueOnce({lyric: [{txt: '当前', total: 0}], hasTrans: false});
  const {resources, setLyric, switchSong} = createResources();
  const first = resources.loadLyrics('netEase', extractFullInfo(song), song);
  const second = resources.loadLyrics('qqMusic', extractFullInfo(song), song);
  switchSong();
  await resources.loadLyrics('netEase', extractFullInfo(song), song);
  completeOld({lyric: [{txt: '旧歌词', total: 0}], hasTrans: true});
  failOld(new Error('旧请求失败'));
  await Promise.all([first, second]);
  expect(setLyric.mock.calls).toEqual([[[{txt: '当前', total: 0}], false, undefined]]);
  expect(toast).not.toHaveBeenCalled();
});

test('设备文件默认不联网查歌词，主动请求失败在歌词页反馈，允许单独重试', async () => {
  const {resources, setLyric} = createResources();
  const info = extractFullInfo(song);
  getLyric.mockResolvedValueOnce({lyric: [], hasTrans: false});
  await resources.loadLyrics('local', info, song);
  expect(getLyric).toHaveBeenCalledWith(expect.objectContaining({matchDeviceLyrics: false}));
  expect(setLyric).toHaveBeenLastCalledWith([], false, undefined, 'request');
  getLyric.mockRejectedValueOnce(new Error('Network Error'));
  await resources.loadLyrics('local', info, song, true);
  expect(setLyric).toHaveBeenLastCalledWith([], false, undefined, 'network');
  expect(toast).not.toHaveBeenCalled();
  getLyric.mockResolvedValueOnce({lyric: [{txt: '歌词', total: 0}], hasTrans: false});
  await resources.loadLyrics('local', info, song, true);
  expect(setLyric).toHaveBeenLastCalledWith([{txt: '歌词', total: 0}], false, undefined);
});

test('封面响应不能更新新歌曲或改写系统媒体信息', async () => {
  let completeArtwork!: (image: string) => void;
  getArtWork.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        completeArtwork = resolve;
      }),
  );
  const {resources, setArtwork, switchSong} = createResources();
  const artwork = resources.loadArtwork(1, song, 1);
  switchSong();
  completeArtwork('file:///old.jpg');
  await artwork;
  expect(setArtwork).not.toHaveBeenCalled();
  expect(updatePlayback).not.toHaveBeenCalled();
});

test('迷你条跳过前奏和说明，拖动进度后跟随全屏歌词', () => {
  const lines = [{txt: '第一句', total: 4}, {txt: '第二句', total: 10}, {txt: '翻译贡献者'}];
  expect(currentLyricIndex(lines, 3.9)).toBeNull();
  expect(currentLyricIndex(lines, 4)).toBe(0);
  expect(currentLyricIndex(lines, 9.8)).toBe(1);
  expect(currentLyricIndex(lines, 20)).toBe(1);
  expect(currentLyricIndex(lines, 5)).toBe(0);
  expect(currentLyricIndex([{txt: '无时间'}], 1)).toBeNull();
  expect(lyricText('[00:01] &quot;歌词&quot; //')).toBe('"歌词"');
});

test('歌词定位保留时间容差，支持空歌词', () => {
  const lines = [
    {txt: '词：署名', total: 0},
    {txt: '原文', total: 5, trans: {txt: '翻译', total: 5}},
  ];
  expect(getLyricIndex(lines, 4.7)).toBe(1);
  expect(getLyricIndex([], 0)).toBeNull();
});
