// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {LyricRow, NeteaseCatalog, QQMusicCatalog, TrackLyrics} from '@openrewind/music';
import parseLyric from '../rewind-ui/utils/parseLyric';
import type {TrackFields, TrackId} from './services/track';

export const emptyLyrics = (): TrackLyrics => ({lyric: [], hasTrans: false});

function translated(lyric: LyricRow[], translation: LyricRow[]): TrackLyrics {
  let next = 0;
  let matched = false;
  const rows = lyric.map((line) => {
    if (line.total == null) return line;
    const time = line.total;
    while (
      next < translation.length &&
      (translation[next].total == null || translation[next].total! < time - 0.3)
    )
      next++;
    const trans = translation[next];
    if (trans?.total != null && Math.abs(trans.total - time) <= 0.3) {
      next++;
      matched = true;
      return {...line, trans};
    }
    return line;
  });
  return {lyric: rows, hasTrans: matched};
}

export async function readQQLyrics(
  api: Pick<QQMusicCatalog, 'getLyric'>,
  id: TrackId,
  title?: string | null,
) {
  const result = await api.getLyric(id);
  if (!result || !Array.isArray(result.lyric) || !Array.isArray(result.trans))
    throw new Error('QQ 音乐歌词响应无效');
  const first = result.lyric[0];
  const hasHeading = title && first?.total === 0 && first.txt.startsWith(title + ' - ');
  return translated(hasHeading ? result.lyric.slice(1) : result.lyric, result.trans);
}

export async function readNeteaseLyrics(
  api: Pick<NeteaseCatalog, 'lyric'>,
  song: TrackFields,
): Promise<TrackLyrics | undefined> {
  if (song.mainTrackId != null && song.mainTrackId > 0)
    return {lyric: [{txt: song.description!, total: 0}], hasTrans: false};
  const response = await api.lyric(song.id!);
  if (!response || response.code !== 200) throw new Error('网易云歌词响应无效');
  if (response.nolyric === true) return emptyLyrics();
  if (response.uncollected === true) return;
  const timed = response.yrc?.lyric
    ? parseLyric(
        response.yrc.lyric,
        response.ytlrc?.lyric || response.tlyric?.lyric,
        response.yromalrc?.lyric || response.romalrc?.lyric,
      )
    : [];
  const lyric: LyricRow[] = timed.length
    ? timed
    : response.lrc
      ? parseLyric(response.lrc.lyric, response.tlyric?.lyric, response.romalrc?.lyric)
      : [];
  if (!lyric.length) return;
  const result = {lyric, hasTrans: lyric.some((row) => !!row.trans)};
  if (response.transUser) result.lyric.push({txt: '翻译贡献者：' + response.transUser.nickname});
  return result;
}
