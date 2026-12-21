import * as z from 'zod/mini';
import {CatalogSchemas} from '@openrewind/music/catalog';
const {response, id} = CatalogSchemas;
import {platformCrypto as crypto} from '../../../src/host/shared/platformNative';
import {parseTimedLyrics as parseLyric} from '@openrewind/music';
import type {QQHttp} from './http';
import type {CatalogTrackId as TrackId} from '@openrewind/music';

const trackLyrics = z.optional(
  z.looseObject({
    code: z.number(),
    data: z.optional(
      z.looseObject({
        songID: id,
        lyric: z.string(),
        trans: z.optional(z.string()),
        roma: z.optional(z.string()),
        crypt: z.number(),
        qrc: z.number(),
      }),
    ),
  }),
);
const lyricResponse = response({req_0: trackLyrics, req_1: trackLyrics});

export function createLyrics(call: QQHttp['call']) {
  async function getLyric(value: TrackId) {
    const result = await call(
      'music.musichallSong.PlayLyricInfo',
      'GetPlayLyricInfo',
      {
        ...(typeof value === 'number' || /^\d+$/.test(value)
          ? {songId: Number(value)}
          : {songMid: value}),
        type: 0,
        crypt: 0,
        qrc: 0,
        qrc_t: 0,
        lrc_t: 0,
        trans: 1,
        trans_t: 0,
        roma: 1,
        roma_t: 0,
      },
      '歌词',
      lyricResponse,
      undefined,
      {qrc: 1, trans: 0, roma: 0},
    );
    if (result.req_0?.code !== 0) throw new Error('QQ 音乐歌词失败：业务码 ' + result.req_0?.code);
    const data = result.req_0.data;
    if (!data) throw new Error('QQ 音乐歌词响应缺少内容');
    if (data.crypt !== 0 || data.qrc !== 0) throw new Error('QQ 音乐未返回请求的逐行歌词格式');
    const [lyric, trans, roma] = await crypto.decodeBase64([
      data.lyric,
      data.trans ?? '',
      data.roma ?? '',
    ]);
    const timed = result.req_1?.code === 0 ? result.req_1.data : undefined;
    // 逐字轨道可能是受保护的载荷，仅解析明文 QRC。
    const rows =
      timed?.crypt === 0 &&
      timed.qrc === 1 &&
      String(timed.songID) === String(data.songID) &&
      /^\s*(?:\[|<)/.test(timed.lyric)
        ? parseLyric(timed.lyric, undefined, roma)
        : [];
    return {
      lyric: rows.some((row) => row.words?.length) ? rows : parseLyric(lyric, undefined, roma),
      trans: parseLyric(trans),
    };
  }

  return {getLyric};
}
