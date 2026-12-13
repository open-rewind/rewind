// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, test} from '@jest/globals';
import {selectLyrics, shareableLine} from './lyricSelection';

test('按首尾扩选和缩选，副歌相同的行仍分别选择', () => {
  const lines = ['甲', '乙', '丙', '甲'];
  const selected = selectLyrics(lines, 1);
  if (!selected || selected === 'overflow') throw new Error('未选中第一句');
  expect(selectLyrics(lines, 1, selected)).toBeUndefined();
  expect(selectLyrics(lines, 0, selected)).toMatchObject({text: '甲\n乙'});
  const range = selectLyrics(lines, 3, selected);
  if (!range || range === 'overflow') throw new Error('未选中连续歌词');
  expect(range.text).toBe('乙\n丙\n甲');
  expect(selectLyrics(lines, 1, range)).toMatchObject({text: '丙\n甲'});
  expect(selectLyrics(lines, 3, range)).toMatchObject({text: '乙\n丙'});
  expect(selectLyrics(lines, 2, range)).toMatchObject({text: '丙'});
});

test('按 Unicode 码点计数，包含换行，超过上限保留原选区', () => {
  const lines = ['字'.repeat(148), '𝄞', '末'];
  const selected = selectLyrics(lines, 0);
  if (!selected || selected === 'overflow') throw new Error('未选中第一句');
  expect(selectLyrics(lines, 1, selected)).toMatchObject({count: 150});
  expect(selectLyrics(lines, 2, selected)).toBe('overflow');
  expect(selected.count).toBe(148);
  expect(selectLyrics(['字'.repeat(151)], 0)).toBe('overflow');
});

test('分享带时间的原文，跳过译文、说明和空行', () => {
  expect(shareableLine({txt: '翻译贡献者'})).toBe('');
  expect(shareableLine({total: 0, txt: '作词 : 作者'})).toBe('');
  expect(shareableLine({total: 0, txt: ' // '})).toBe('');
  expect(shareableLine({total: 1, txt: '原文', trans: {txt: '译文'}})).toBe('原文');
});
