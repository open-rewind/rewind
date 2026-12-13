// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {LyricRow} from '@openrewind/music';
import {lyricText} from './lyricPosition';

export const lyricLimit = 150;
export type Selection = {first: number; last: number; text: string; count: number};

export function shareableLine(row: LyricRow) {
  if (!Number.isFinite(row.total)) return '';
  const text = lyricText(row.txt);
  if (/^(作词|作曲|编曲|制作人|词曲|填词|混音|录音|母带|词|曲)\s*[:：]/.test(text)) return '';
  return text;
}

export function selectLyrics(lines: readonly string[], index: number, selected?: Selection) {
  let first = index;
  let last = index;
  if (selected) {
    if (index < selected.first) last = selected.last;
    else if (index > selected.last) first = selected.first;
    else if (selected.first === selected.last) return undefined;
    else if (index === selected.first) {
      first++;
      last = selected.last;
    } else if (index === selected.last) {
      last--;
      first = selected.first;
    }
  }
  const text = lines.slice(first, last + 1).join('\n');
  const count = Array.from(text).length;
  return count > lyricLimit ? ('overflow' as const) : {first, last, text, count};
}
