import type {LyricRow, LyricWord} from '@openrewind/music';

export function currentWordIndex(words: readonly LyricWord[], positionMs: number) {
  let low = 0;
  let high = words.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (words[mid].startMs <= positionMs) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

export function nextLyricBoundary(rows: readonly LyricRow[], positionMs: number) {
  const index = getLyricIndex(rows, positionMs / 1000);
  if (index == null) return;
  const row = rows[index];
  const next = rows[index + 1];
  let boundary =
    next?.total != null && (row.words?.length || next.words?.length)
      ? Math.round(next.total * 1000)
      : Infinity;
  for (const voice of [row, row.trans, ...(row.background ?? [])]) {
    const words = voice?.words;
    if (!words?.length) continue;
    const word = words[currentWordIndex(words, positionMs) + 1];
    if (word) boundary = Math.min(boundary, word.startMs);
  }
  if (boundary > positionMs && Number.isFinite(boundary)) return boundary;
}

export function lyricText(text: string) {
  return text
    .replace(/&apos;/g, "'")
    .replace(/\/\//g, '')
    .replace(/&quot;/g, '"')
    .replace(/\[.+?\]/g, '')
    .trim();
}

export function currentLyricIndex(lines: readonly LyricRow[] | null, seconds: number) {
  if (!lines?.length || (lines[0].total != null && seconds < lines[0].total)) return null;
  return getLyricIndex(lines, seconds);
}

export function getLyricIndex(lines: readonly LyricRow[] | null, seconds: number) {
  if (!lines?.length) return null;
  if (lines[0].total != null && seconds < lines[0].total) return 0;
  let selected: number | null = null;
  for (let index = 0; index < lines.length; index++) {
    const total = lines[index].total;
    const lead = lines[index].words?.length || lines[index - 1]?.words?.length ? 0 : 0.3;
    if (total != null && Number.isFinite(total) && seconds + lead >= total) selected = index;
  }
  return selected;
}
