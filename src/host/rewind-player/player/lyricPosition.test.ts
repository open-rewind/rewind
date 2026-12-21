// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {currentWordIndex, getLyricIndex, nextLyricBoundary} from './lyricPosition';

const words = [
  {text: '日', startMs: 1000, endMs: 1170},
  {text: '出', startMs: 1250, endMs: 1500},
];

test('字词按绝对毫秒定位，间奏保留已唱部分，回拖可回到首字之前', () => {
  expect([1000, 1200, 1250, 1500, 999].map((ms) => currentWordIndex(words, ms))).toEqual([
    0, 0, 1, 1, -1,
  ]);
  expect(currentWordIndex([], 0)).toBe(-1);
});

test('两次进度之间按主唱、背景和下一行的起点唤醒，唱完停止', () => {
  const rows = [
    {
      txt: '日出',
      total: 1,
      words,
      background: [{txt: '呀', words: [{text: '呀', startMs: 1100, endMs: 1200}]}],
    },
    {txt: '尾', total: 1.5},
  ];
  expect([700, 1000, 1100, 1250, 1500].map((ms) => nextLyricBoundary(rows, ms))).toEqual([
    1000,
    1100,
    1250,
    1500,
    undefined,
  ]);
});

test('逐字歌词的前后切换不使用逐行歌词的提前量', () => {
  const rows = [
    {txt: '序', total: 0},
    {txt: '日出', total: 1, words},
    {txt: '尾', total: 1.5},
  ];
  expect([0.9, 1, 1.4, 1.5].map((time) => getLyricIndex(rows, time))).toEqual([0, 1, 1, 2]);
});
