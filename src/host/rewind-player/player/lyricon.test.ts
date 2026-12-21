// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import type {PlaybackSnapshot} from '@openrewind/music';
jest.unstable_mockModule('react-native', () => ({NativeModules: {}}));
const {LyriconOutput} = await import('./lyricon');

test('词幕按队列项同步，进度更新不重复传歌词，关闭时释放连接', async () => {
  const bridge = {
    supported: true,
    sync: jest
      .fn<
        (song: string | null, playing: boolean, ms: number, translation: boolean) => Promise<void>
      >()
      .mockResolvedValue(undefined),
    stop: jest.fn(),
  };
  const output = new LyriconOutput(bridge);
  const state: PlaybackSnapshot = {
    entry: {
      entryId: 'a',
      track: {title: '标题', artists: ['甲'], ref: {sourceId: 'local', trackId: '7'}},
    },
    durationMs: 3000,
    status: 'playing',
    positionMs: 500,
  };
  const rows = [
    {txt: '甲', total: 0.1, words: [{text: '甲', startMs: 100, endMs: 600}]},
    {txt: '乙', total: 2, trans: {txt: 'B'}},
    {txt: '说明'},
  ];
  await output.sync(false, 'a', state, rows, true);
  await output.sync(true, 'b', state, rows, true);
  expect(bridge.sync).not.toHaveBeenCalled();
  await output.sync(true, 'a', state, rows, true);
  expect(JSON.parse(bridge.sync.mock.calls[0][0]!)).toMatchObject({
    name: '标题',
    lyrics: [
      {begin: 100, end: 2000, words: [{text: '甲', begin: 100, end: 600}]},
      {begin: 2000, end: 3000, translation: 'B'},
    ],
  });
  await output.sync(true, 'a', {...state, status: 'paused', positionMs: 2100}, rows, false);
  expect(bridge.sync).toHaveBeenLastCalledWith(null, false, 2100, false);
  await output.sync(false, 'a', state, rows, false);
  output.stop();
  expect(bridge.stop).toHaveBeenCalledTimes(1);
});
