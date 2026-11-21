// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource, SourceManifest, SourceHost} from '../../packages/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.netease',
  name: '网易云音乐',
  version: '1.1.0',
  apiVersion: 1,
  pages: [
    {id: 'search', title: '网易云音乐搜索', view: 'search'},
    {id: 'account', title: '网易云音乐账号', view: 'account'},
  ],
  updateRepository: 'https://github.com/open-rewind/rewind',
  permissions: {requestHosts: ['music.163.com'], mediaHosts: ['*.music.126.net'], session: true},
} as const satisfies SourceManifest;

async function request(host: SourceHost, path: string, session = false) {
  const result = await host.get('https://music.163.com' + path, {session});
  if (result.status !== 200) throw new Error('网易云音乐 HTTP ' + result.status);
  return JSON.parse(result.text);
}
async function read<T>(host: SourceHost, path: string, session = false): Promise<T> {
  const data = await request(host, path, session);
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
  async account(action, key, host) {
    if (action === 'status') {
      const result = await request(host, '/api/nuser/account/get', true);
      if (result.code === 301 || (result.code === 200 && result.account === null))
        return {state: 'signedOut'};
      if (result.code !== 200 || !result.account?.id)
        throw new Error('网易云账号状态异常（' + result.code + '）');
      return {state: 'authorized'};
    }
    if (action === 'begin') {
      const result = await read<{unikey: string}>(host, '/api/login/qrcode/unikey?type=3', true);
      if (!result.unikey) throw new Error('网易云未返回扫码标识');
      return {
        state: 'waiting',
        key: result.unikey,
        url: 'https://music.163.com/login?codekey=' + encodeURIComponent(result.unikey),
      };
    }
    if (!key) throw new Error('缺少扫码标识');
    const result = await request(
      host,
      '/api/login/qrcode/client/login?type=3&key=' + encodeURIComponent(key),
      true,
    );
    switch (result.code) {
      case 800:
        return {state: 'expired'};
      case 801:
        return {state: 'waiting'};
      case 802:
        return {state: 'confirm'};
      case 803: {
        const status = await read<{account: {id: number} | null}>(
          host,
          '/api/nuser/account/get',
          true,
        );
        if (!status.account?.id) throw new Error('扫码成功后未取得账号会话');
        return {state: 'authorized'};
      }
      default:
        throw new Error(result.message || '扫码失败（' + result.code + '）');
    }
  },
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
      true,
    );
    const track = data.find((entry) => String(entry.id) === id);
    if (track?.freeTrialInfo) throw new Error('网易云歌曲仅提供试听');
    if (track?.code !== 200 || !track.url)
      throw new Error('网易云未返回播放授权（' + track?.code + '）');
    return track.url.replace(/^http:\/\//, 'https://');
  },
} satisfies MusicSource;
