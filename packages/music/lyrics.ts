// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {parse} from '@gondola-lyrics/kit/parser';
import {
  Alignment,
  getEnrichedLineContentText,
  getEnrichedLineAnnotationRomanText,
  type EnrichedLineBackground,
  type EnrichedWord,
} from '@gondola-lyrics/model';
import type {CatalogLyricLine, LyricWord} from './index';

function timedWords(input: EnrichedWord[], offset: number, lineEnd?: number) {
  const words: LyricWord[] = [];
  let prefix = '';
  for (let i = 0; i < input.length; i++) {
    const {text, time} = input[i];
    if (!time && !text.trim()) {
      prefix += text;
      continue;
    }
    if (!time) return;
    const startMs = Math.max(0, time.start - offset);
    const end = time.end ?? input[i + 1]?.time?.start;
    const endMs = end == null ? lineEnd : end - offset;
    if (endMs == null || endMs < startMs || startMs < (words.at(-1)?.startMs ?? 0)) return;
    words.push({text: prefix + text, startMs, endMs});
    prefix = '';
  }
  const last = words.at(-1);
  if (!last) return;
  if (prefix) words[words.length - 1] = {...last, text: last.text + prefix};
  return words;
}

function toLine(line: EnrichedLineBackground, offset: number): CatalogLyricLine | undefined {
  const txt = getEnrichedLineContentText(line.content);
  if (!txt.trim() || !line.time) return;
  const start = Math.max(0, line.time.start - offset);
  const endMs = line.time.end == null ? undefined : Math.max(start, line.time.end - offset);
  const words = timedWords(line.content?.words ?? [], offset, endMs);
  const translation = line.annotation?.translations[0]?.text;
  const roman = line.annotation?.romans[0];
  const alignment = line.alignment;
  return {
    txt,
    total: start / 1000,
    min: Math.floor(start / 60000),
    sec: Math.floor(start / 1000) % 60,
    ms: start % 1000,
    dis: false,
    endMs,
    words,
    trans: translation ? {txt: translation, total: start / 1000} : undefined,
    romanization: roman && getEnrichedLineAnnotationRomanText(roman),
    alignment:
      alignment === Alignment.RIGHT ? 'right' : alignment === Alignment.LEFT ? 'left' : undefined,
  };
}

export function parseTimedLyrics(
  original: string,
  translations?: string,
  romans?: string,
): CatalogLyricLine[] {
  const input = translations || romans ? {original, translations, romans} : original;
  const parsed = parse(input, {annotationTolerance: 300});
  if (!parsed) return [];
  const offset = parsed.lyric.meta?.offset ?? 0;
  const rows: CatalogLyricLine[] = [];
  for (const line of parsed.lyric.lines) {
    const row = toLine(line, offset);
    if (!row) continue;
    const background = line.backgrounds.flatMap((voice) => toLine(voice, offset) ?? []);
    rows.push(background.length ? {...row, background} : row);
  }
  return rows.sort((a, b) => a.total - b.total);
}
