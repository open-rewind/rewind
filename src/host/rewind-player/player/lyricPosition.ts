import type {LyricRow} from '../../shared/rewind-ui/utils/parseLyric';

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
    if (total != null && Number.isFinite(total) && seconds + 0.3 >= total) selected = index;
  }
  return selected;
}
