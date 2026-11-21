// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource, SourceManifest, SourceHost} from '../../packages/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.netease',
  name: '网易云音乐',
  version: '1.0.1',
  apiVersion: 1,
  pages: [{id: 'search', title: '网易云音乐搜索', view: 'search'}],
  updateRepository: 'https://github.com/open-rewind/rewind',
  permissions: {requestHosts: ['music.163.com'], mediaHosts: ['*.music.126.net']},
} as const satisfies SourceManifest;

async function read<T>(host: SourceHost, path: string): Promise<T> {
  const result = await host.get('https://music.163.com' + path);
  if (result.status !== 200) throw new Error('网易云音乐 HTTP ' + result.status);
  const data = JSON.parse(result.text);
  if (data.code !== 200)
    throw new Error(
      '网易云音乐业务码 ' +
        data.code +
        (typeof data.message === 'string' ? ' · ' + data.message : ''),
    );
  return data;
}
type Song = {
  id: number;
  name: string;
  artists: {name: string}[];
  album: {name: string};
  duration: number;
};
export default {
  async search(query, cursor, host) {
    const offset = Number(cursor ?? 0);
    const {result} = await read<{result: {songCount: number; songs?: Song[]}}>(
      host,
      '/api/search/get/web?type=1&limit=30&offset=' + offset + '&s=' + encodeURIComponent(query),
    );
    if (result.songCount === 0) return {tracks: []};
    if (!Array.isArray(result.songs)) throw new Error('网易云音乐响应缺少歌曲列表');
    const tracks = result.songs.map((song) => ({
      id: String(song.id),
      title: song.name,
      artists: song.artists.map((a) => a.name),
      album: song.album.name,
      durationMs: song.duration,
    }));
    const next = offset + tracks.length;
    return {tracks, cursor: tracks.length && next < result.songCount ? String(next) : undefined};
  },
  async resolve(id, highQuality, host) {
    if (!/^\d+$/.test(id)) throw new Error('网易云曲目标识无效');
    const {data} = await read<{
      data: {id: number; code: number; url: string | null; freeTrialInfo: unknown}[];
    }>(
      host,
      '/api/song/enhance/player/url?ids=' +
        encodeURIComponent('[' + id + ']') +
        '&br=' +
        (highQuality ? 320000 : 128000),
    );
    const track = data.find((entry) => String(entry.id) === id);
    if (track?.freeTrialInfo) throw new Error('网易云歌曲仅提供试听');
    if (track?.code !== 200 || !track.url)
      throw new Error('网易云未返回播放授权（' + track?.code + '）');
    return track.url.replace(/^http:\/\//, 'https://');
  },
} satisfies MusicSource;
