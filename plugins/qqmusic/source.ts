// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource, SourceHost, SourceManifest} from '../../packages/plugin-sdk';

export const manifest = {
  id: 'org.openrewind.qqmusic',
  name: 'QQ 音乐',
  version: '1.0.0',
  apiVersion: 1,
  updateRepository: 'https://github.com/open-rewind/rewind',
  pages: [{id: 'search', title: 'QQ 音乐搜索', view: 'search'}],
  permissions: {
    requestHosts: ['u.y.qq.com'],
    mediaHosts: ['*.qqmusic.qq.com', '*.music.tc.qq.com'],
    storage: true,
  },
} as const satisfies SourceManifest;

async function call<T>(
  host: SourceHost,
  module: string,
  method: string,
  param: Record<string, unknown>,
): Promise<T> {
  const data = {
    comm: {
      ct: 24,
      cv: 4747474,
      format: 'json',
      platform: 'yqq.json',
      uin: '0',
      g_tk: 5381,
      g_tk_new_20200303: 5381,
    },
    req_0: {module, method, param},
  };
  const response = await host.get(
    'https://u.y.qq.com/cgi-bin/musicu.fcg?data=' + encodeURIComponent(JSON.stringify(data)),
  );
  if (response.status !== 200) throw new Error('QQ 音乐 HTTP ' + response.status);
  const envelope = JSON.parse(response.text);
  if (envelope.code !== 0 || envelope.req_0?.code !== 0 || !envelope.req_0.data)
    throw new Error('QQ 音乐业务码 ' + envelope.code + '/' + envelope.req_0?.code);
  return envelope.req_0.data;
}
type Song = {
  mid: string;
  name: string;
  singer: {name: string}[];
  album: {name: string};
  interval: number;
};
type Cursor = {sid: string; nextpage: number; nextpage_start: Record<string, unknown>};
export default {
  async search(query, cursor, host) {
    const previous: Cursor | undefined = cursor ? JSON.parse(cursor) : undefined;
    const result = await call<{
      body: {item_song?: {items?: Song[]}};
      meta: Cursor & {ret: number; is_filter?: number};
    }>(host, 'music.adaptor.SearchAdaptor', 'do_search_v2', {
      searchid: previous?.sid ?? String(Date.now()),
      search_type: 100,
      page_num: 30,
      query,
      page_id: previous?.nextpage ?? 1,
      highlight: 0,
      grp: 1,
      ...(previous ? {page_start: previous.nextpage_start} : {}),
    });
    const {meta, body} = result;
    if (meta.ret !== 0 || (meta.is_filter ?? 0) < 0) throw new Error('QQ 音乐搜索被拒绝');
    const items = body.item_song?.items;
    if (!items && meta.nextpage !== -1) throw new Error('QQ 音乐响应缺少曲目');
    return {
      tracks: (items ?? []).map((s) => ({
        id: s.mid,
        title: s.name,
        artists: s.singer.map((a) => a.name),
        album: s.album.name,
        durationMs: s.interval * 1000,
      })),
      cursor:
        meta.nextpage === -1 || meta.nextpage_start.song === -1
          ? undefined
          : JSON.stringify({
              sid: meta.sid,
              nextpage: meta.nextpage,
              nextpage_start: meta.nextpage_start,
            }),
    };
  },
  async resolve(mid, highQuality, host) {
    let guid = host.storage.get('guid');
    if (!guid) {
      guid = String(Math.floor(Math.random() * 9_000_000_000) + 1_000_000_000);
      host.storage.set('guid', guid);
    }
    const {track_info} = await call<{track_info: {type: number; file: {media_mid: string}}}>(
      host,
      'music.pf_song_detail_svr',
      'get_song_detail_yqq',
      {song_mid: mid},
    );
    if (!track_info?.file?.media_mid) throw new Error('QQ 音乐缺少媒体标识');
    const data = await call<{sip?: string[]; midurlinfo: {result: number; purl: string}[]}>(
      host,
      'music.vkey.GetVkey',
      'UrlGetVkey',
      {
        guid,
        songmid: [mid],
        songtype: [track_info.type],
        filename: [(highQuality ? 'M800' : 'M500') + track_info.file.media_mid + '.mp3'],
        uin: '0',
        ctx: 0,
      },
    );
    const item = data.midurlinfo?.[0];
    if (!item?.purl || item.result !== 0)
      throw new Error('QQ 音乐未返回播放授权（' + item?.result + '）');
    if (/^https?:\/\//.test(item.purl)) return item.purl.replace(/^http:/, 'https:');
    const hosts = data.sip?.length
      ? data.sip
      : (
          await call<{sip: string[]}>(
            host,
            'music.audioCdnDispatch.cdnDispatch',
            'GetCdnDispatch',
            {guid, uid: '0', use_new_domain: 1, use_ipv6: 1},
          )
        ).sip;
    const base = hosts?.find((url) => /^https?:\/\//.test(url));
    if (!base) throw new Error('QQ 音乐未提供 CDN 地址');
    return base.replace(/^http:/, 'https:').replace(/\/$/, '') + '/' + item.purl.replace(/^\//, '');
  },
} satisfies MusicSource;
