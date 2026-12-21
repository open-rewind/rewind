// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {currentWordIndex, getLyricIndex} from './lyricPosition';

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

test('逐字歌词的前后切换不使用逐行歌词的提前量', () => {
  const rows = [
    {txt: '序', total: 0},
    {txt: '日出', total: 1, words},
    {txt: '尾', total: 1.5},
  ];
  expect([0.9, 1, 1.4, 1.5].map((time) => getLyricIndex(rows, time))).toEqual([0, 1, 1, 2]);
});
